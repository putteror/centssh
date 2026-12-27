// Loopback only. Optional test files belong to Rust's disposable temp directory.
const { Server } = require("ssh2"),
  crypto = require("crypto");
const kex = process.argv[2];
const key = kex?.startsWith("curve")
  ? require("ssh2").utils.generateKeyPairSync("ed25519").private
  : crypto
      .generateKeyPairSync("rsa", { modulusLength: 2048 })
      .privateKey.export({ type: "pkcs1", format: "pem" });
const token = crypto.randomUUID();
let data = Buffer.alloc(0);
const fs = require("node:fs");
const bulk = process.argv[3] ? fs.openSync(process.argv[3], "wx+") : null;
let client;
if (process.env.CENTSSH_TEST_KEY_DIR) {
  const pair = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  for (const encrypted of [true, false]) {
    const file = require("node:path").join(process.env.CENTSSH_TEST_KEY_DIR,
      encrypted ? "locked.pem" : "plain.pem");
    fs.writeFileSync(file, pair.privateKey.export({
      type: "pkcs1", format: "pem",
      ...(encrypted ? {cipher: "aes-256-cbc", passphrase: token} : {}),
    }), {flag: "wx", mode: 0o600});
    if (!encrypted) client = require("ssh2").utils.parseKey(fs.readFileSync(file));
  }
}
const server = new Server(
  { hostKeys: [key], ...(kex ? { algorithms: { kex: [kex] } } : {}) },
  (c) => {
    c.on("error", () => {})
      .on("authentication", (a) => {
        if (a.method === "password" && a.password === token) return a.accept();
        if (a.method === "publickey" && client && a.key.data.equals(client.getPublicSSH()) &&
          (!a.signature || client.verify(a.blob, a.signature, a.hashAlgo) === true)) return a.accept();
        a.reject(["password", "publickey"]);
      })
      .on("ready", () =>
        c.on("session", (accept) => {
          const s = accept();
          s.on("exec", (ok, reject, info) => {
            if (!info.command.includes("/proc/stat")) return reject();
            const ch = ok();
            ch.write("1000 420 53.2 37 4096 2048 12345.5\n");
            ch.exit(0);
            ch.end();
          });
          s.on("pty", (ok) => ok())
            .on("window-change", (ok) => ok?.())
            .on("shell", (ok) => {
              const ch = ok();
              ch.on("data", (d) => ch.write(d));
            });
          s.on("sftp", (ok) => {
            let listed = false,
              staged = Buffer.alloc(0);
            const f = ok(),
              attrs = () => ({
                mode: 0o100644,
                size: bulk === null ? data.length : fs.fstatSync(bulk).size,
                uid: 0,
                gid: 0,
                mtime: 1,
                atime: 1,
              });
            f.on("REALPATH", (i) =>
              f.name(i, [{ filename: "/mock", longname: "/mock", attrs: {} }]),
            )
              .on("OPENDIR", (i) => f.handle(i, Buffer.from("d")))
              .on("READDIR", (i) => {
                if (listed) return f.status(i, 1);
                listed = true;
                f.name(i, [
                  { filename: "test", longname: "test", attrs: attrs() },
                ]);
              })
              .on("LSTAT", (i) =>
                attrs().size ? f.attrs(i, attrs()) : f.status(i, 2),
              )
              .on("OPEN", (i) => f.handle(i, Buffer.from("f")))
              .on("WRITE", (i, h, o, b) => {
                if (bulk === null) staged = Buffer.concat([staged, b]);
                else fs.writeSync(bulk, b, 0, b.length, o);
                f.status(i, 0);
              })
              .on("READ", (i, h, o, n) => {
                if (bulk === null) return o < data.length
                  ? f.data(i, data.subarray(o, o + n)) : f.status(i, 1);
                const buf = Buffer.alloc(n);
                const len = fs.readSync(bulk, buf, 0, n, o);
                return len ? f.data(i, buf.subarray(0, len)) : f.status(i, 1);
              })
              .on("SETSTAT", (i) => f.status(i, 0))
              .on("RENAME", (i) => {
                data = staged;
                staged = Buffer.alloc(0);
                f.status(i, 0);
              })
              .on("REMOVE", (i) => {
                staged = Buffer.alloc(0);
                f.status(i, 0);
              })
              .on("CLOSE", (i) => f.status(i, 0));
          });
        }),
      );
  },
).listen(0, "127.0.0.1", () =>
  process.stdout.write(server.address().port + " " + token + "\n"),
);
process.stdin.resume().on("end", () => process.exit());
