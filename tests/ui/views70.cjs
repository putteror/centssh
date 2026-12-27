const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1200, height: 780 } });
    p.setDefaultTimeout(5000);
    await p.route("**/*", (route) => {
      let path = new URL(route.request().url()).pathname;
      if (path === "/" || path.startsWith("/assets/"))
        return route.fulfill({
          path: "dist" + (path === "/" ? "/index.html" : path),
        });
      return route.abort();
    });
    if (process.env.MOCK_MAC) await p.addInitScript(() => {
      Object.defineProperty(navigator, "platform", {value: "MacIntel"});
    });
    await p.addInitScript(() => {
      window.ops = [];
      window.writes = [];
      Object.defineProperty(navigator, "clipboard", {value: {
        writeText: async text => {window.clip = text;},
        readText: async () => window.clip,
      }});
      window.__TAURI_INTERNALS__ = {
        invoke: async (_, { op, a }) => {
          if (op === "write") window.writes.push(a.text);
          if (op === "read" && window.dropSession === a.id) throw Error("Session ended");
          if (op === "next") {
            if (window.bigDrop && a.chunk) {
              await new Promise(resolve => setTimeout(resolve, 130));
              if (++window.bigDrop === 6)
                await new Promise(resolve => { window.finishDrop = resolve; });
            }
            window.received = a.chunk || window.received;
            return a.chunk ? atob(a.chunk).length : 0;
          }
          window.ops.push(op);
          if (op === "clipboard_read") return window.clip;
          if (op === "clipboard_write") { window.clip = a.text; return null; }
if(op==="monitor")return {total:100,idle:45,ram:62,disk:23,uptime:90000,rx:1000,tx:500}
if(op==="text")return "mock content"
if(op==="edit_text"){window.edited=a;return null}
          if (op === "save") window.saved = JSON.parse(a.data);
          if (op === "read" && window.nanoFrame) {
            const frame = window.nanoFrame;
            window.nanoFrame = "";
            return btoa(frame);
          }
          if (op === "read" && !window.printed) {
            window.printed = true;
            return btoa("Hello terminal\r\n\x1b[32mGreen\x1b[0m");
          }
          if (op === "init")
            return {
              home: "/mock",
              mode: "Portable",
              saved: JSON.stringify({
                sites: [
                  {
                    name: "Mock",
                    user: "demo",
                    host: "localhost",
                    port: 22,
                    folder: "",
                    id: "test",
                    mode: "Both",
                    key: "",
                  },
                ],
                cfg: { fontSize: 14 },
              }),
            };
          if (op === "probe") return { fp: "mock", new: !!a.temporary };
          if (op === "auth" && window.rejectLogin)
            throw Error("Session(-18) Username/PublicKey combination invalid");
          if (op === "auth") return "/remote";
          if (op === "list")
            return [
              ["file10", false, 2, 300, "755"],
              ["file2", false, 100, 100, "644"],
              ["folder", true, 0, 50, "700"],
            ];
          return null;
        },
      };
    });
    await p.goto("http://localhost/");
    for (const theme of ["dark", "light"]) {
      if (theme === "light")
        await p.locator('nav [title="Light mode"]').click();
      await p.locator('html[data-theme="' + theme + '"] .inspector').waitFor();
      for (const [width, height] of [
        [850, 590],
        [1200, 780],
      ]) {
        await p.setViewportSize({ width, height });
        assert(
          await p
            .locator(".heading")
            .evaluate((el) => el.scrollWidth <= el.clientWidth),
        );
      }
    }
    assert.equal(await p.locator(".host-art").count(), 0);
    await p.locator('nav [title="Settings"]').click();
    const palettes = new Set();
    for (const key of ["arctic","soft","light","ivory","graphite", "midnight", "carbon", "obsidian"]) {
      await p.getByLabel("Appearance").selectOption(key);
      await p.waitForFunction((k) => window.saved.theme === k, key);
      palettes.add(
        await p.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue("--bg"),
        ),
      );
    }
    assert.equal(palettes.size, 8);
    await p.setViewportSize({ width: 850, height: 590 });
    const preview = p.locator(".term-preview");
    assert(
      await preview.evaluate(
        (el) =>
          el.clientHeight >= parseFloat(getComputedStyle(el).lineHeight) * 3 &&
          el.scrollHeight <= el.clientHeight + 1,
      ),
    );
    await p.setViewportSize({ width: 1200, height: 780 });
    await p.getByLabel("Color scheme").selectOption("Amber");
    await p.getByText("Save changes").click();
    await p.locator('nav [title="Light mode"]').click();
    await p.locator('nav [title="Dark mode"]').click();
    assert.equal(await p.evaluate(() => window.saved.theme), "obsidian");
    console.log("PASS appearance choices, dark preference and inspector");
    await p.evaluate(() => (window.ops = []));
    await p.getByRole("button", { name: "Quick Connect" }).click();
    await p.locator("form input").nth(0).fill("localhost");
    await p.locator("form input").nth(2).fill("test");
    await p.locator("form select").selectOption("Both");
    await p.getByText("Continue", { exact: true }).click();
    assert.equal(await p.locator('input[type="checkbox"]').count(), 0);
    await p.getByText("Trust once & connect", { exact: true }).click();
    await p.locator(".shell").waitFor();
    async function checkFit() {
      await p.waitForFunction(() => {
        const views = [...document.querySelectorAll(".xterm-screen")].filter(
          (el) => el.clientHeight,
        );
        return (
          views.length &&
          views.every((el) => {
            const r = el.getBoundingClientRect(),
              box = el.closest(".screen").getBoundingClientRect();
            return (
              r.bottom <= box.bottom - 11 &&
              r.right <= box.right - 11 &&
              r.height > box.height - 55
            );
          })
        );
      });
    }
    for (const [width, height] of [
      [1188, 780],
      [850, 590],
      [1200, 780],
    ]) {
      await p.setViewportSize({ width, height });
      await checkFit();
    }
    console.log("PASS preview and terminal padding at three sizes");

    assert.equal(await p.getByLabel("Terminal colors").inputValue(), "Amber");
    await p
      .locator(".xterm-rows")
      .getByText("Hello terminal", { exact: false })
      .first()
      .waitFor();
    await p.waitForFunction(() => {
      const span = document.querySelector(".xterm-rows span");
      return span && getComputedStyle(span).color === "rgb(255, 204, 120)";
    });

    const word = await p.locator(".xterm-rows span").first().boundingBox();
    await p.mouse.dblclick(word.x + 5, word.y + 5);
    await p.keyboard.press("Meta+c");
    assert.equal(await p.evaluate(() => window.clip), "Hello");
    await p.keyboard.press("Meta+v");
    await p.evaluate(() => window.clip = "first\nsecond");
    p.once("dialog", d => d.dismiss());
    await p.keyboard.press("Meta+v");
    await p.locator(".terminal-host textarea").evaluate(el => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", "native");
      el.dispatchEvent(new ClipboardEvent("paste", {clipboardData, bubbles:true, cancelable:true}));
    });
    await p.keyboard.press("Control+c");
    await p.waitForFunction(() => window.writes.includes("\x03"));
    assert.deepEqual(await p.evaluate(() => window.writes), ["Hello","native","\x03"]);
    console.log("PASS Command C/V, native paste, multiline cancellation and Ctrl+C");
    await p.evaluate(() => {
      window.nanoFrame = "\x1b[?1049h\x1b[?2004h\x1b[2J\x1b[HGNU nano 7.2\r\n";
      window.writes = [];
      window.clip = "a".repeat(2041) + "🙂\n" + "ทดสอบ\n".repeat(4000);
    });
    await p.locator(".xterm-rows").getByText("GNU nano").waitFor();
    if (process.env.MOCK_MAC) {
      assert(await p.evaluate(() => ["clipboard_read", "clipboard_write"].every(o => window.ops.includes(o))));
      await p.evaluate(() => window.nanoFrame = "\x1b[?1000h\x1b[2;1HSELECTABLE");
      const label = p.locator(".xterm-rows").getByText("SELECTABLE");
      await label.waitFor();
      const box = await label.boundingBox();
      await p.keyboard.down("Alt");
      await p.mouse.move(box.x + 1, box.y + 5);
      await p.mouse.down();
      await p.mouse.move(box.x + 45, box.y + 5, {steps:5});
      await p.mouse.up();
      await p.keyboard.up("Alt");
      await p.mouse.click(box.x + 8, box.y + 5, {button:"right"});
      await p.locator(".context button").first().click();
      assert.match(await p.evaluate(() => window.clip), /^SEL/);
      await p.evaluate(() => window.nanoFrame = "\x1b[?1000l\x1b[3;1HMOUSE-OFF");
      await p.locator(".xterm-rows").getByText("MOUSE-OFF").waitFor();
      await p.mouse.click(box.x + 8, box.y + 5, {button:"right"});
      await p.locator(".context button").last().click();
      await p.waitForFunction(() => window.writes.some(t => t.includes("SEL")));
      await p.evaluate(() => {
        window.writes = [];
        window.clip = "a".repeat(2041) + "🙂\n" + "ทดสอบ\n".repeat(4000);
      });
      console.log("PASS macOS mock IPC, Option-drag with mouse reporting and context copy/paste");
    }
    p.once("dialog", d => d.accept());
    await p.keyboard.press("Meta+v");
    await p.keyboard.press("Control+k");
    await p.waitForFunction(() => window.writes.includes("\x0b"));
    assert(await p.evaluate(() => window.writes.every(s => s.length <= 2048 && !/[\uD800-\uDBFF]$/.test(s))
      && window.writes.join("") === "\x1b[200~" + window.clip.replaceAll("\n", "\r") + "\x1b[201~\x0b"));
    await p.evaluate(() => window.nanoFrame = "\x1b[2J\x1b[HGNU nano 7.2\r\nEND-PASTE");
    await p.locator(".xterm-rows").getByText("END-PASTE").waitFor();
    await p.evaluate(() => window.nanoFrame = "\x1b[?2004l\x1b[?1049l");
    await p.locator(".xterm-rows").getByText("Hello terminal").waitFor();
    console.log("PASS alternate screen, Unicode bracketed paste, Ctrl+K, redraw and exit");
    await p.locator('nav button[title="SFTP"]').click();
    await p.locator(".files table").first().waitFor();
    p.once("dialog", (d) => d.accept());
    await p.locator('button[title="Disconnect SSH and SFTP"]').click();
    await p.locator(".listing").waitFor();
    assert.equal(await p.locator(".entry").count(), 1);
    assert.deepEqual(
      await p.evaluate(() =>
        window.ops.filter((op) => ["history", "save", "record"].includes(op)),
      ),
      [],
    );
    await p.evaluate(() => (window.ops = []));
    console.log("PASS temporary session, no site or history writes");

    await p.getByText("SSH + SFTP", { exact: true }).click();
    await p.locator("form .primary").click();
    const t = p.getByLabel("Terminal colors");
    const colors = new Set();
    for (const name of [
      "Graphite",
      "Midnight",
      "Paper",
      "Green CRT",
      "Amber",
      "Classic CMD",
    ]) {
      await t.selectOption(name);
      await p.waitForFunction((n) => window.saved.cfg.palette === n, name);

      colors.add(
        await p
          .locator(".screen")
          .evaluate((el) => getComputedStyle(el).backgroundColor),
      );
    }
    assert.equal(colors.size, 6);
    assert.equal(
      await p
        .locator(".xterm-rows")
        .evaluate((el) => getComputedStyle(el).color),
      "rgb(204, 204, 204)",
    );
    console.log("PASS 6 terminal schemes");
    for (const [title, view] of [
      ["Terminal", ".shell"],
      ["SFTP", ".files > .panels"],
      ["Transfers", ".queue"],
      ["SFTP", ".files > .panels"],
      ["Terminal", ".shell"],
    ]) {
      await p.locator('nav button[title="' + title + '"]').click();
      await p.locator(view).waitFor();
      assert.equal(
        await p
          .locator(".shell:visible,.files > .panels:visible,.queue:visible")
          .count(),
        1,
      );
      const h = (await p.locator(view).boundingBox()).height;
      assert(h > 450);
      console.log(title, h);
    }
    assert.deepEqual(
      await p.evaluate(() =>
        window.ops.filter((o) => ["probe", "auth", "close"].includes(o)),
      ),
      ["probe", "auth"],
    );
    const nav = (title) =>
      p.locator('nav button[title="' + title + '"]').click();
assert.equal(await p.evaluate(()=>window.ops.includes("monitor")),false)
await p.getByRole("button",{name:"Monitor",exact:true}).click()
await p.getByText("62%").waitFor()
await p.getByText("Stop monitoring").click()
await nav("SFTP")
for(const i of [1,0]){
const pane=p.locator(".files .panels section").nth(i)
await pane.locator("tbody tr").nth(i+1).click()
await pane.locator('[title="Open in CentSSH editor"]').click()
await p.locator(".cm-content").waitFor()
if(i===1){
await p.locator(".cm-content").click()
await p.keyboard.press(process.env.MOCK_MAC ? "Meta+a" : "Control+a")
await p.keyboard.insertText("updated")
p.once("dialog",d=>d.accept())
await p.getByRole("button",{name:"Save",exact:true}).click()
await p.waitForFunction(()=>window.edited?.text==="updated"&&window.edited.remote)
}
await p.locator(".documents").getByText("Files",{exact:true}).click()
}
assert.equal(await p.locator('[title="Close file"]').count(),2)
for(let i=0;i<2;i++)await p.locator('[title="Close file"]').first().click()
console.log("PASS monitor toggle, multiple editor tabs and remote save")
    for (const pane of await p.locator(".files .panels section").all()) {
      const clear = pane.locator('[title="Clear selection"]');
      if (await clear.isVisible()) await clear.click();
      const rows = pane.locator("tbody tr");
      const selected = pane.locator("tr[aria-selected=true]");
      const copies = () => p.evaluate(() => window.ops.filter(op => op === "copy").length);
      const before = await copies();
      await rows.nth(1).dblclick();
      assert.equal(await selected.count(), 0);
      await rows.nth(1).click();
      await rows.nth(2).click({ modifiers: ["Control"] });
      await rows.nth(1).click();
      assert.equal(await selected.count(), 1);
      assert.match(await selected.innerText(), /file10/);
      await rows.nth(2).click();
      assert.equal(await selected.count(), 0);
      const lists = await p.evaluate(() => window.ops.filter(op => op === "list").length);
      await rows.first().dblclick();
      await p.waitForFunction(n => window.ops.filter(op => op === "list").length > n, lists);
      assert.equal(await copies(), before);
    }
    console.log("PASS double click never transfers and repeat click deselects on both sides");
    const panes = p.locator(".files .panels section");
    for (const i of [0, 1]) {
      const row = panes.nth(i).locator("tbody tr").nth(1);
      await row.click();
      const direction = i ? "Download" : "Upload";
      for (const drag of [false, true]) {
        const before = await p.evaluate(() => window.ops.filter(op => op === "copy").length);
        let question = "";
        p.once("dialog", async d => {
          question = d.message();
          await d.dismiss();
        });
        if (drag) await row.dragTo(panes.nth(1-i).locator("tbody tr").first());
        else await p.locator('.arrows [title="' + direction + '"]').click();
        assert(question.startsWith(direction), question);
        assert(question.includes("file2") && question.includes("To: ") && question.includes("/remote"));
        assert.equal(await row.getAttribute("aria-selected"), "true");
        assert.equal(await p.evaluate(() => window.ops.filter(op => op === "copy").length), before);
      }
      await row.click();
    }
    console.log("PASS dismiss upload/download confirmation via arrows and drag without copying");

    for (const theme of ["dark", "light"]) {
      await p.evaluate(
        (t) => (document.documentElement.dataset.theme = t),
        theme,
      );
      for (let i = 0; i < 2; i++) {
        const pane = p.locator(".files .panels section").nth(i);
        const rows = pane.locator("tbody tr");
        const bg = (row) =>
          row
            .locator("td")
            .evaluateAll((cells) =>
              cells.map((c) => getComputedStyle(c).backgroundColor),
            );
        await rows.nth(1).click();
        const chosen = await bg(rows.nth(1));
        assert.equal(new Set(chosen).size, 1);
        assert.notEqual(chosen[0], (await bg(rows.first()))[0]);
        assert.equal(
          await rows.nth(1).locator(".selection-mark").innerText(),
          "✓",
        );
        assert.match(
          await pane.locator(".selection-summary").innerText(),
          /file2/,
        );
        await rows.nth(2).click({ modifiers: ["Control"] });
        assert.equal(await pane.locator("tr[aria-selected=true]").count(), 2);
        assert.deepEqual(await bg(rows.nth(1)), chosen);
        await pane.locator('[title="Clear selection"]').click();
        assert.equal(await pane.locator("tr[aria-selected=true]").count(), 0);
      }
    }
    console.log(
      "PASS single/multiple selection, highlighting and clear, both themes and panes",
    );
    const names = (i) =>
      p
        .locator("table")
        .nth(i)
        .locator("tbody tr td:first-child")
        .allTextContents()
        .then((a) => a.map((v) => v.trim()));
    const check = async (i, first) =>
      assert.deepEqual(await names(i), [
        "folder",
        first,
        first === "file2" ? "file10" : "file2",
      ]);
    const sort = async (i, k) =>
      p.locator("table").nth(i).locator("th button").nth(k).click();
    await check(0, "file2");
    await sort(0, 0);
    await check(0, "file10");
    await check(1, "file2");
    await sort(1, 1);
    await check(1, "file10");
    await sort(1, 1);
    await check(1, "file2");
    await sort(0, 2);
    await check(0, "file2");
    await sort(0, 2);
    await check(0, "file10");
    await sort(1, 3);
    await check(1, "file2");
    await sort(1, 3);
    await check(1, "file10");
    await p.locator('button[title="Refresh"]').first().click();
    await check(0, "file10");
    console.log(
      "PASS sort by name, size, timestamps, permissions, independent panes, refresh",
    );
    assert(
      await p
        .locator(".files .scroll")
        .first()
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );

    const handle = await p.locator("th i").first().boundingBox();
    const initial = (await p.locator("th").first().boundingBox()).width;
    await p.mouse.move(handle.x + 2, handle.y + 5);
    await p.mouse.down();
    await p.mouse.move(handle.x + 72, handle.y + 5);
    await p.mouse.up();
    assert((await p.locator("th").first().boundingBox()).width > initial);
    p.once("dialog", d => d.accept());
    await p.locator(".files .panels section").last().evaluate(el => {
      window.bigDrop = 1;
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array(1048576)], "large.bin"));
      el.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: dt }));
    });
    const meter = p.locator(".live-transfer progress");
    await p.waitForFunction(() => window.finishDrop && document.querySelector(".live-transfer progress")?.value === 50);
    assert(await meter.isVisible());
    assert.match(await p.locator(".live-transfer").innerText(), /512.0 KiB \/ 1.00 MiB/);
    const live = p.locator(".live-transfer");
    await live.getByText("Pause", {exact:true}).click();
    await p.evaluate(() => window.finishDrop());
    await live.getByText("Paused", {exact:true}).waitFor();
    let warning = "";
    p.once("dialog", d => { warning = d.message(); return d.dismiss(); });
    await p.locator('[title="Disconnect SSH and SFTP"]').click();
    assert.match(warning, /transfers will stop/);
    assert.equal(await meter.evaluate(el => el.value), 62.5);
    await live.getByText("Resume", {exact:true}).click();
    await meter.waitFor({state: "detached"});
    p.once("dialog", d => d.accept());
    const cancels = await p.evaluate(() => window.ops.filter(op => op === "cancel").length);
    await p.locator(".files .panels section").last().evaluate(el => {
      window.bigDrop = 1;
      window.finishDrop = null;
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array(1048576)], "cancel.bin"));
      el.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: dt }));
    });
    await p.waitForFunction(() => !!window.finishDrop);
    await live.getByText("Cancel", {exact:true}).click();
    await p.evaluate(() => window.finishDrop());
    await meter.waitFor({state: "detached"});
    assert.equal(await p.evaluate(() => window.ops.filter(op => op === "cancel").length), cancels + 1);
    assert.equal(await p.evaluate(() => window.bigDrop), 6);
    await p.evaluate(() => { window.bigDrop = 0; });
    console.log("PASS inline pause, resume and cancel before next chunk");
    await p.evaluate(() => { window.received = null; });
    console.log("PASS SFTP live progress at 50% and cleanup on completion");
    p.once("dialog", (dialog) => dialog.accept());
    await p
      .locator(".files .panels section")
      .last()
      .evaluate((el) => {
        const dt = new DataTransfer();
        dt.items.add(new File(["example"], "mock.txt"));
        el.dispatchEvent(
          new DragEvent("drop", { bubbles: true, dataTransfer: dt }),
        );
      });
    await p.waitForFunction(() => window.received);
    assert.equal(await p.evaluate(() => atob(window.received)), "example");
    await nav("Transfers");
    await p.getByText("Completed", { exact: false }).first().waitFor();
    console.log("PASS resize and simulated external file drop");
    await nav("Terminal");
    await p.locator('button[title="Duplicate session"]').click();
    await p.locator("form .primary").click();
    await p.getByText("Split ↕").click();
    assert.equal(await p.locator(".shell:visible").count(), 2);
    await checkFit();
    await p.getByText("Single", { exact: true }).click();
    await nav("SFTP");
    const activeSession = p.locator(".session:visible");
    const remotePane = activeSession.locator(".files .panels section").last();
    await remotePane.locator("tbody tr").nth(1).click();
    await remotePane.locator('[title="Open in CentSSH editor"]').click();
    await activeSession.locator(".cm-content").click();
    await p.keyboard.press(process.env.MOCK_MAC ? "Meta+a" : "Control+a");
    await p.keyboard.insertText("unsaved recovery");
    await activeSession.locator('[data-dirty="true"]').waitFor();
    await activeSession.evaluate(el => window.dropSession = el.dataset.session);
    await p.getByRole("alertdialog").getByText("Close", {exact:true}).click();
    await activeSession.getByText("Copy text").waitFor();
    assert.match(await activeSession.locator(".cm-content").innerText(), /unsaved recovery/);
    assert(await activeSession.getByText("Save", {exact:true}).isDisabled());
    console.log("PASS transfer close guard and offline draft recovery");
    await nav("Hosts");
    await p.evaluate(() => (window.rejectLogin = true));
    await p.getByText("SSH + SFTP", { exact: true }).click();
    await p.locator("form .primary").click();
    await p.getByRole("alertdialog").waitFor();
    assert.match(
      await p.getByRole("alertdialog").innerText(),
      /Authentication failed/,
    );
    console.log(
      "PASS duplicate, vertical split and authentication diagnostics",
    );
  } finally {
    await b.close();
  }
})();
