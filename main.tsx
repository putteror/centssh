import { MonitorPanel, DocumentTabs } from "./workbench";
import {
  lightStyles,
  applyTheme,
  colors,
  terminalNames,
  darkStyles,
} from "./palettes";
import React, { useEffect as effect, useState as state, useRef } from "react";
import { createRoot } from "react-dom/client";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { version } from "./package.json";

function canLeave(root: ParentNode, action: string) {
  const risks = [];
  if (root.querySelector('[data-dirty="true"]')) risks.push("Unsaved edits will be lost.");
  if (root.querySelector(".live-transfer")) risks.push("Active and queued transfers will stop.");
  return !risks.length || confirm([...risks, action].join("\n"));
}
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import {
  Server,
  SquareTerminal,
  Folder,
  Settings,
  Star,
  Plus,
  Copy,
  Pencil,
  Trash2,
  Search,
  Monitor,
  File,
  Upload,
  Download,
  RefreshCw,
  ArrowUp,
  Sun,
  Moon,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  ArrowLeftRight,
  Columns2,
  X,
} from "lucide-react";
import "@xterm/xterm/css/xterm.css";
import "./style.css";
import "./modern.css";
import logo from "./logo.png";
const call = (op: string, a: any = {}): Promise<any> =>
  invoke("call", { op, a });
const uid = () => crypto.randomUUID();
const blank = {
  name: "",
  host: "",
  port: 22,
  user: "",
  key: "",
  folder: "",
  local: "",
  remote: "",
  color: "#00d4ef",
  mode: "Both",
  note: "",
  fav: false,
};
const defaults = {
  fontFamily: "JetBrains Mono, Consolas, monospace",
  fontSize: 14,
  cursorStyle: "block" as const,
  cursorBlink: true,
  scrollback: 10000,
  copy: false,
  palette: "Classic CMD",
};
let config = defaults;
const macTerminal = /^Mac/.test(navigator.platform);
function Shell({ id, fail, cfg, choose }) {
  const [menu, setMenu] = state(null);
  const pasting = useRef(false);
  const copyText = (text: string) => macTerminal
    ? call("clipboard_write", { id, text })
    : navigator.clipboard.writeText(text);
  function allow(text) {
    return (
      !/[\r\n]/.test(text) ||
      confirm(
        "Paste multiple lines into this terminal? Commands may run immediately.",
      )
    );
  }
  async function clipboard(copy) {
    setMenu(null);
    const t = term.current;
    if (!t || (!copy && pasting.current)) return;
    if (!copy) pasting.current = true;
    t.focus();
    try {
      if (copy) {
        if (!t.hasSelection()) return;
        await copyText(t.getSelection());
      } else {
        const value = macTerminal
          ? await call("clipboard_read", { id })
          : await navigator.clipboard.readText();
        if (term.current === t && el.current?.clientWidth &&
            el.current.contains(document.activeElement) && value && allow(value)) {
          t.paste(value);
          t.refresh(0, t.rows - 1);
        }
      }
    } catch (e) {
      alert(String(e).includes("8 MiB") ? "Clipboard text exceeds 8 MiB." :
        "Clipboard unavailable. Try the system Edit menu.");
    } finally {
      if (!copy) pasting.current = false;
    }
  }
  const el = useRef(null),
    find = useRef(new SearchAddon()),
    fitter = useRef<FitAddon>(null),
    term = useRef<Terminal>(null);
  effect(() => {
    const { copy, palette, ...settings } = cfg;
    const t = (term.current = new Terminal({
        ...settings,
        macOptionClickForcesSelection: true,
        altClickMovesCursor: !macTerminal,
        theme: colors(palette),
      })),
      fit = (fitter.current = new FitAddon());
    t.loadAddon(fit);
    t.loadAddon(find.current);
    t.open(el.current);
    let alive = true,
      writes = Promise.resolve();
    const send = (op, data) => {
      writes = writes
        .then(async () => {
          if (!alive) return;
          if (op !== "write" || data.text.length <= 2048) {
            await call(op, { id, ...data });
            return;
          }
          // Release the SSH session lock between chunks so nano can redraw.
          // Keep the complete bracketed paste ahead of later keystrokes.
          const text = data.text;
          for (let start = 0; alive && start < text.length;) {
            let end = Math.min(start + 2048, text.length);
            if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
            await call("write", { id, text: text.slice(start, end) });
            start = end;
          }
        })
        .catch(e => {
          if (alive) {
            alive = false;
            fail(e);
          }
        });
    };
    t.onData((text) => send("write", { text }));
    t.onResize((d) => send("size", d));
    let autoCopy: ReturnType<typeof setTimeout>;
    t.onSelectionChange(() => {
      clearTimeout(autoCopy);
      if (config.copy && t.hasSelection()) {
        autoCopy = setTimeout(() => {
          if (alive && t.hasSelection()) copyText(t.getSelection()).catch(() => {});
        }, 150);
      }
    });
    const observer = new ResizeObserver(() => {
      if (el.current?.clientWidth) {
        fit.fit();
        t.focus();
      }
    });
    const node = el.current;
    let repaint = 0;
    const redraw = () => {
      cancelAnimationFrame(repaint);
      repaint = requestAnimationFrame(() => {
        if (alive && node.clientWidth && node.clientHeight) t.refresh(0, t.rows - 1);
      });
    };
    window.addEventListener("focus", redraw);
    document.addEventListener("visibilitychange", redraw);
    node.addEventListener("paste", redraw, true);
    // WKWebView may deliver a native Edit event instead of a Command keydown.
    const command = (e: KeyboardEvent) => {
      if (!e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing) return;
      const key = e.code === "KeyC" ? "c" : e.code === "KeyV" ? "v" : e.key.toLowerCase();
      if (key !== "c" && key !== "v") return;
      if (key === "c" && !t.hasSelection()) return;
      if (!macTerminal && !navigator.clipboard) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) void clipboard(key === "c").then(redraw);
    };
    const copySelection = (e: ClipboardEvent) => {
      if (!e.clipboardData || !t.hasSelection()) return;
      e.clipboardData.setData("text/plain", t.getSelection());
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const paste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text/plain");
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!pasting.current && text && allow(text)) t.paste(text);
    };
    const zoom = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      t.options.fontSize = Math.min(
        48,
        Math.max(8, t.options.fontSize + (e.deltaY < 0 ? 1 : -1)),
      );
      fit.fit();
    };
    node.addEventListener("keydown", command, true);
    node.addEventListener("copy", copySelection, true);
    node.addEventListener("paste", paste, true);
    node.addEventListener("wheel", zoom, { capture: true, passive: false });
    observer.observe(node);
    async function read() {
      if (!alive) return;
      try {
        let data = await call("read", { id });
        if (!alive) return;
        if (data) {
          t.write(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), () => {
            if (alive) setTimeout(read, 1);
          });
        } else setTimeout(read, 45);
      } catch (e) {
        if (alive) fail(e);
      }
    }
    read();
    return () => {
      alive = false;
      observer.disconnect();
      clearTimeout(autoCopy);
      cancelAnimationFrame(repaint);
      window.removeEventListener("focus", redraw);
      document.removeEventListener("visibilitychange", redraw);
      node.removeEventListener("paste", redraw, true);
      node.removeEventListener("keydown", command, true);
      node.removeEventListener("copy", copySelection, true);
      node.removeEventListener("paste", paste, true);
      node.removeEventListener("wheel", zoom, true);
      t.dispose();
    };
  }, []);
  effect(() => {
    const { copy, palette, ...options } = cfg;
    term.current.options = { ...options, theme: colors(palette) };
    const frame = requestAnimationFrame(() => {
      if (el.current?.clientWidth) fitter.current.fit();
    });
    return () => cancelAnimationFrame(frame);
  }, [cfg]);
  return (
    <section className="shell">
      <div className="bar">
        <SquareTerminal /> Terminal <MonitorPanel id={id} />
        <aside />
        <select
          aria-label="Terminal colors"
          title="Colors for all terminals"
          value={cfg.palette}
          onChange={(e) => choose(e.target.value)}
        >
          {terminalNames.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <Search />
        <input
          placeholder="Find in terminal"
          onKeyDown={(e) =>
            e.key === "Enter" && find.current.findNext(e.currentTarget.value)
          }
        />
        <button
          title="Fullscreen"
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : el.current.closest(".shell").requestFullscreen()
          }
        >
          ⛶ Fullscreen
        </button>
      </div>
      <div
        className="screen"
        style={{
          background: colors(cfg.palette).background,
          color: colors(cfg.palette).foreground,
        }}
        onClick={() => setMenu(null)}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu({
            left: Math.min(innerWidth - 170, e.clientX),
            top: Math.min(innerHeight - 110, e.clientY),
          });
        }}
      >
        <div className="terminal-host" ref={el} />
      </div>
      {menu && (
        <div className="context" style={menu}>
          <button disabled={!term.current?.hasSelection()} onClick={() => clipboard(true)}>Copy{macTerminal && " ⌘C"}</button>
          <button onClick={() => clipboard(false)}>Paste{macTerminal && " ⌘V"}</button>
          {macTerminal && <small>⌥ + drag to select</small>}
        </div>
      )}
    </section>
  );
}
function join(p, n, r) {
  return p.replace(/[\\/]$/, "") + (r || p.startsWith("/") ? "/" : "\\") + n;
}
const byName = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});
function ordered(rows, [key, dir]: number[]) {
  return [...rows].sort((a, b) => {
    if (a[1] !== b[1]) return Number(b[1]) - Number(a[1]);
    let diff =
      key === 0 || key === 4
        ? byName.compare(a[key], b[key])
        : (a[key] ?? -1) - (b[key] ?? -1);
    return diff * dir || byName.compare(a[0], b[0]);
  });
}
function Files({ link, fail }) {
  const [request, openFile] = state(null);
  const [sort, sortBy] = state([
      [0, 1],
      [0, 1],
    ]),
    [widths, width] = state([
      [125, 76, 145, 66],
      [125, 76, 145, 66],
    ]);
  const [action, ask] = state(null);
  const pathsRef = useRef(null),
    latest = useRef([0, 0]),
    alive = useRef(true);
  function resize(e, i, col) {
    const x = e.clientX,
      start = widths[i][col];
    const move = (ev) =>
      width((old) =>
        old.map((side, k) =>
          k === i
            ? side.map((w, c) =>
                c === col ? Math.max(65, start + ev.clientX - x) : w,
              )
            : side,
        ),
      );
    window.addEventListener("pointermove", move);
    window.addEventListener(
      "pointerup",
      () => window.removeEventListener("pointermove", move),
      { once: true },
    );
  }
  async function manage(i, op, name = "") {
    const n = selected[i][0],
      remote = !!i,
      path = join(paths[i], op === "mkdir" ? name : n, remote);
    if (
      (op === "mkdir" || op === "rename") &&
      (!name.trim() || /[\\/]/.test(name) || [".", ".."].includes(name))
    )
      return fail("Invalid file name");
    if (op === "delete" && !confirm("Permanently delete " + path + "?")) return;
    try {
      if (op === "mkdir") await call("mkdir", { id, path, remote });
      else await call("manage", { id, action: op, path, name, remote });
      await list(i);
    } catch (e) {
      fail(e);
    }
  }

  const { id } = link,
    [paths, P] = state([link.local, link.remote]),
    [rows, R] = state([[], []]),
    [selected, S] = state([[], []]),
    [jobs, J] = state([]),
    [drag, D] = state(-1);
  const [history, historySet] = state([]),
    [editCopy, markEdit] = state(null);
  effect(() => {
    if (link.temporary) return;
    call("history", { site: link.siteId })
      .then((r) => historySet(r || []))
      .catch(fail);
  }, []);
  const queue = useRef(Promise.resolve()),
    controls = useRef(new Map());
  pathsRef.current = paths;
  async function list(i, p = pathsRef.current[i]) {
    const seq = ++latest.current[i];
    try {
      let data = await call("list", { id, path: p, remote: !!i });
      if (!alive.current || latest.current[i] !== seq) return;
      R((old) => old.map((v, k) => (k === i ? data : v)));
      P((old) => old.map((v, k) => (k === i ? p : v)));
      select(i, []);
    } catch (e) {
      fail(e);
    }
  }
  function select(i, ns) {
    S((old) => old.map((v, k) => (k === i ? ns : v)));
  }
  effect(() => {
    list(0);
    list(1);
  }, []);
  effect(
    () => () => {
      alive.current = false;
      controls.current.forEach((c) => (c.cancel = true));
    },
    [],
  );
  function transfer(
    i,
    names = selected[i],
    external: File[] = [],
    basePaths = paths,
    original = null,
    openAfter = false,
  ) {
    if (!names.length) return false;
    const remote = link.name + "  " + basePaths[1];
    const local = external.length ? "Local device" : "Local  " + basePaths[0];
    const preview = names.slice(0, 5).map(n => n.replace(/[\r\n]/g, " "));
    if (names.length > 5) preview.push("+" + (names.length - 5) + " more");
    if (!confirm([
      (i ? "Download " : "Upload ") + names.length + (names.length === 1 ? " item?" : " items?"),
      "From: " + (i ? remote : local),
      "To: " + (i ? local : remote),
      "",
      ...preview,
      "",
      "The originals will stay in place.",
      ...(openAfter ? ["Open the local copy for editing. Save before choosing Upload saved changes."] : []),
    ].join("\n"))) return false;
    select(i, []);
    for (const name of names) {
      const file = external.find((f) => f.name === name);
      const row =
        original ||
        (file ? [name, false, file.size] : rows[i].find((v) => v[0] === name));
      if (!row) continue;
      let job = {
          name,
          key: uid(),
          status: "Queued",
          up: !i,
          retry: () => transfer(i, [name], external, basePaths, row, openAfter),
        },
        ctl = { paused: false, cancel: false };
      controls.current.set(job.key, ctl);
      J((old) => [job, ...old]);
      const update = (status, done = false, progress = {}) => {
        if (done && !link.temporary)
          call("record", {
            site: link.siteId,
            time: Date.now(),
            name,
            up: !i,
            result: ["Completed", "Cancelled", "Skipped"].includes(status)
              ? status
              : "Failed",
          })
            .then((r) => historySet(r || []))
            .catch(fail);
        J((old) =>
          old.map((v) => (v.key === job.key ? { ...v, ...progress, status, done } : v)),
        );
      };
      async function check() {
        while (ctl.paused && !ctl.cancel) {
          update("Paused");
          await new Promise((r) => setTimeout(r, 150));
        }
        if (ctl.cancel) throw Error("Cancelled");
      }
      async function copy([n, dir, size], base, depth = 0) {
        await check();
        if (
          depth > 60 ||
          !n ||
          /[\\/]/.test(n) ||
          n === "." ||
          n === ".." ||
          (i &&
            navigator.userAgent.includes("Windows") &&
            /[:<>*?"|]|[. ]$/.test(n))
        )
          throw Error("Invalid path");
        const dest = [join(base[0], n, false), join(base[1], n, true)];
        if (dir) {
          await call("mkdir", { id, path: dest[1 - i], remote: !i });
          for (const child of await call("list", {
            id,
            path: dest[i],
            remote: !!i,
          }))
            await copy(child, dest, depth + 1);
          return;
        }
        update("Transferring…", false, { current: n, bytes: 0, size });
        const data = {
          id,
          local: dest[0],
          remote: dest[1],
          up: !i,
          size,
          browserSize: file?.size,
        };
        if ((await call("copy", data)) === "exists") {
          if (!confirm("Overwrite " + dest[1 - i] + "?"))
            throw Error("Skipped");
          await call("copy", { ...data, overwrite: true });
        }
        let bytes = 0,
          t = performance.now();
        let lastPaint = 0;
        while (true) {
          await check();
          let chunk;
          if (file) {
            const bytesIn = new Uint8Array(
              await file.slice(bytes, bytes + 131072).arrayBuffer(),
            );
            let raw = "";
            for (let k = 0; k < bytesIn.length; k += 8192)
              raw += String.fromCharCode(...bytesIn.subarray(k, k + 8192));
            chunk = btoa(raw).replace(/=+$/, "");
          }
          let b = await call("next", { id, chunk });
          if (!b) break;
          bytes += b;
          const now = performance.now();
          if (lastPaint && now - lastPaint < 100 && bytes !== size && !ctl.paused) continue;
          lastPaint = now;
          const rate = (bytes * 1000) / Math.max(1, now - t);
          update(
            (size ? Math.min(99, Math.floor(100 * bytes / size)) + "% · " : "") +
              (rate / 1048576).toFixed(2) + " MiB/s" +
              (size ? " · " + Math.max(0, Math.ceil((size - bytes) / rate)) + "s left" : ""),
            false, { bytes },
          );
        }
        if (size != null && bytes !== size)
          throw Error("Size changed during transfer");
      }
      queue.current = queue.current.then(async () => {
        try {
          await copy(row, basePaths);
          update("Completed", true);
          if (openAfter) {
            const path = join(basePaths[0], name, false);
            try {
              await call("manage", { id, action: "edit", path, remote: false });
              markEdit({ name, basePaths });
            } catch (e) {
              fail(e);
            }
          }
        } catch (e) {
          await call("cancel", { id }).catch(() => {});
          update(String(e), true);
        } finally {
          controls.current.delete(job.key);
          if (
            alive.current &&
            !ctl.cancel &&
            pathsRef.current[1 - i] === basePaths[1 - i]
          )
            await list(1 - i);
        }
      });
    }
    return true;
  }
  function transferButtons(job) {
    function change(cancel: boolean) {
      const ctl = controls.current.get(job.key);
      if (!ctl || ctl.cancel) return;
      if (cancel) ctl.cancel = true;
      else ctl.paused = !ctl.paused;
      const flags = { paused: ctl.paused, cancelling: ctl.cancel };
      J(old => old.map(v => v.key === job.key ? { ...v, ...flags } : v));
    }
    return (
      <>
        <button disabled={job.cancelling} onClick={() => change(false)}>
          {job.paused ? "Resume" : "Pause"}
        </button>
        <button disabled={job.cancelling} onClick={() => change(true)}>
          {job.cancelling ? "Cancelling..." : "Cancel"}
        </button>
      </>
    );
  }
  const pending = jobs.filter(j => !j.done);
  const active = pending[pending.length - 1];
  const percent = j => j.status === "Completed" ? 100 :
    j.size ? Math.min(99, 100 * j.bytes / j.size) : j.current && !j.done ? undefined : 0;
  const volume = n => n >= 1073741824 ? (n / 1073741824).toFixed(2) + " GiB" :
    n >= 1048576 ? (n / 1048576).toFixed(2) + " MiB" :
    n >= 1024 ? (n / 1024).toFixed(1) + " KiB" : n + " B";
  return (
    <div className="files">
      {link.offline && <div className="bar">Disconnected · Copy your edits before closing this tab.</div>}
      <DocumentTabs id={id} request={request} fail={fail} offline={link.offline} />
      {editCopy && (
        <div className="bar editor">
          Editing local copy · {editCopy.name}
          <aside />
          <button
            onClick={async () => {
              try {
                const copy = (
                  await call("list", {
                    id,
                    path: editCopy.basePaths[0],
                    remote: false,
                  })
                ).find((r) => r[0] === editCopy.name);
                if (!copy || copy[1]) throw Error("Local copy missing");
                if (transfer(0, [editCopy.name], [], editCopy.basePaths, copy)) markEdit(null);
              } catch (e) {
                fail(e);
              }
            }}
          >
            Upload saved changes
          </button>
          <button onClick={() => markEdit(null)}>Dismiss</button>
        </div>
      )}
      <div className="panels" style={link.offline ? {display:"none"} : undefined}>
        {paths.map((p, i) => (
          <React.Fragment key={i}>
            {i === 1 && (
              <div className="arrows">
                <button
                  title="Upload"
                  disabled={!selected[0].length}
                  onClick={() => transfer(0)}
                >
                  →
                </button>
                <button
                  title="Download"
                  disabled={!selected[1].length}
                  onClick={() => transfer(1)}
                >
                  ←
                </button>
              </div>
            )}
            <section
              className={drag === 1 - i ? "drop" : ""}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (i === 1 && e.dataTransfer.files.length) {
                  const files = Array.from(e.dataTransfer.files);
                  if (
                    Array.from(e.dataTransfer.items).some(
                      (item) => item.webkitGetAsEntry?.()?.isDirectory,
                    )
                  )
                    fail("Use the local pane for folders.");
                  else
                    transfer(
                      0,
                      files.map((f) => f.name),
                      files,
                    );
                } else if (drag === 1 - i) transfer(drag);
                D(-1);
              }}
            >
              <div className="bar">
                {i ? <Server /> : <Monitor />}
                {i ? link.name : "Local"}
                <aside />
                <button
                  title="New folder"
                  onClick={() => ask({ i, op: "mkdir", value: "" })}
                >
                  <Plus />
                </button>
                <button
                  title="Rename"
                  disabled={selected[i].length !== 1}
                  onClick={() =>
                    ask({ i, op: "rename", value: selected[i][0] })
                  }
                >
                  <Pencil />
                </button>
                <button
                  title="Open in CentSSH editor"
                  disabled={
                    selected[i].length !== 1 ||
                    !rows[i].some((r) => r[0] === selected[i][0] && !r[1])
                  }
                  onClick={() =>
                    openFile({
                      name: selected[i][0],
                      remote: !!i,
                      path: join(paths[i], selected[i][0], i),
                    })
                  }
                >
                  Edit
                </button>
                {i === 1 && (
                  <button
                    title="Download and edit local copy"
                    disabled={
                      selected[i].length !== 1 ||
                      !rows[i].some((r) => r[0] === selected[i][0] && !r[1])
                    }
                    onClick={() => transfer(1, selected[1], [], paths, null, true)}
                  >
                    External
                  </button>
                )}
                {!i ? (
                  <button
                    title="Open in text editor"
                    disabled={selected[i].length !== 1}
                    onClick={() => manage(i, "edit")}
                  >
                    External
                  </button>
                ) : (
                  <button
                    title="Permissions"
                    disabled={selected[i].length !== 1}
                    onClick={() =>
                      ask({
                        i,
                        op: "mode",
                        value: rows[i].find(
                          (r) => r[0] === selected[i][0],
                        )?.[4],
                      })
                    }
                  >
                    chmod
                  </button>
                )}
                <button
                  title="Delete"
                  disabled={selected[i].length !== 1}
                  onClick={() => manage(i, "delete")}
                >
                  <Trash2 />
                </button>
                <button title="Refresh" onClick={() => list(i)}>
                  <RefreshCw />
                </button>
              </div>
              <div className="bar">
                <button
                  onClick={() =>
                    list(
                      i,
                      p
                        .replace(/[\\/][^\\/]+[\\/]?$/, "")
                        .replace(/^([a-z]:)$/i, "$1\\") || "/",
                    )
                  }
                >
                  <ArrowUp />
                </button>
                <input
                  className="wide"
                  key={p}
                  defaultValue={p}
                  onKeyDown={(e) =>
                    e.key === "Enter" && list(i, e.currentTarget.value)
                  }
                />
              </div>
              <div className="scroll">
                <table
                  style={{
                    tableLayout: "fixed",
                    width: widths[i].reduce((a, b) => a + b, 0),
                    minWidth: "100%",
                  }}
                >
                  <colgroup>
                    {widths[i].map((v, k) => (
                      <col key={k} style={{ width: v }} />
                    ))}
                  </colgroup>
                  <thead>
                    <tr>
                      {["Name", "Size", "Modified", "Mode"].map((h, c) => (
                        <th
                          key={h}
                          aria-sort={
                            sort[i][0] !== [0, 2, 3, 4][c]
                              ? "none"
                              : sort[i][1] === 1
                                ? "ascending"
                                : "descending"
                          }
                        >
                          <button
                            onClick={() => {
                              const key = [0, 2, 3, 4][c];
                              sortBy((old) =>
                                old.map(([k, d], idx) =>
                                  idx === i
                                    ? [key, key === k ? -d : 1]
                                    : [k, d],
                                ),
                              );
                            }}
                          >
                            {h}{" "}
                            {sort[i][0] === [0, 2, 3, 4][c]
                              ? sort[i][1] === 1
                                ? "↑"
                                : "↓"
                              : ""}
                          </button>
                          <i onPointerDown={(e) => resize(e, i, c)} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ordered(rows[i], sort[i]).map(([n, d, b, m, perm]) => (
                      <tr
                        key={n}
                        aria-selected={selected[i].includes(n)}
                        className={selected[i].includes(n) ? "on" : ""}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", n);
                          D(i);
                          if (!selected[i].includes(n)) select(i, [n]);
                        }}
                        onDragEnd={() => D(-1)}
                        onClick={(e) =>
                          select(
                            i,
                            selected[i].includes(n)
                              ? selected[i].filter((v) => v !== n)
                              : e.ctrlKey || e.metaKey
                                ? [...selected[i], n]
                                : [n],
                          )
                        }
                        onDoubleClick={d ? () => list(i, join(p, n, i)) : undefined}
                      >
                        <td title={n}>
                          <span className="selection-mark" aria-hidden="true">
                            {selected[i].includes(n) ? "✓" : ""}
                          </span>
                          {d ? <Folder /> : <File />} {n}
                        </td>
                        <td title={String(b)}>
                          {d
                            ? "—"
                            : b >= 1048576
                              ? (b / 1048576).toFixed(1) + " MiB"
                              : b >= 1024
                                ? (b / 1024).toFixed(1) + " KiB"
                                : b + " B"}
                        </td>
                        <td>{m ? new Date(m * 1000).toLocaleString() : ""}</td>
                        <td>{perm}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="selection-summary" role="status">
                <span title={selected[i].join(", ")}>
                  {selected[i].length
                    ? selected[i].length +
                      " selected · " +
                      selected[i].join(", ")
                    : rows[i].length + " items"}
                </span>
                {selected[i].length > 0 && (
                  <button
                    title="Clear selection"
                    aria-label="Clear selection"
                    onClick={() => select(i, [])}
                  >
                    <X />
                  </button>
                )}
              </div>
            </section>
          </React.Fragment>
        ))}
      </div>
      {action && (
        <div className="overlay">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              manage(
                action.i,
                action.op,
                e.currentTarget.elements["value"].value,
              );
              ask(null);
            }}
          >
            <h2>
              {
                {
                  rename: "Rename",
                  mode: "Permissions (octal)",
                  mkdir: "New folder",
                }[action.op]
              }
            </h2>
            <input
              required
              autoFocus
              name="value"
              defaultValue={action.value}
            />
            <div className="bar">
              <button type="button" onClick={() => ask(null)}>
                Cancel
              </button>
              <button className="primary">Apply</button>
            </div>
          </form>
        </div>
      )}
      {active && (
        <div className="live-transfer">
          <div>
            {active.up ? <Upload /> : <Download />}
            <b>{active.up ? "Upload" : "Download"}</b>
            <span title={active.current || active.name}>{active.current || active.name}</span>
            {pending.length > 1 && <small>+{pending.length - 1} queued</small>}
            {active.size != null && <small>{volume(active.bytes)} / {volume(active.size)}</small>}
            <strong>{active.status}</strong>
            {transferButtons(active)}
          </div>
          <progress aria-label={active.current || active.name} max={100} value={percent(active)} />
        </div>
      )}
      <section className="queue">
        <b>Transfers ({jobs.length})</b>
        {!jobs.length && <p>No transfers in this session.</p>}
        {jobs.map((j) => (
          <div className="bar" key={j.key}>
            {j.up ? <Upload /> : <Download />}
            {j.name}
            <aside />
            <progress
              max={100}
              aria-label={j.current || j.name}
              value={percent(j)}
            />
            {j.status}
            {j.done && j.status !== "Completed" && (
              <button onClick={j.retry}>Retry</button>
            )}
            {!j.done && transferButtons(j)}
          </div>
        ))}
        {!link.temporary && <h3>Transfer history</h3>}
        {history.map((v, i) => (
          <div className="bar" key={i}>
            {v.up ? <Upload /> : <Download />}
            {v.name}
            <aside />
            {v.result} · {new Date(v.time).toLocaleString()}
          </div>
        ))}
      </section>
    </div>
  );
}
function Diagnostic({ error, dismiss, retry, edit }) {
  const { message, site, stage } = error;
  const blocked = /host key changed/i.test(message);
  const progress = blocked
    ? "✓ TCP  ·  ✓ SSH handshake  ·  ✗ Host fingerprint"
    : stage === "Connection"
      ? /handshake|negotiation/i.test(message)
        ? "✓ TCP  ·  ✗ SSH handshake"
        : "✗ Network connection"
      : stage === "Channel"
        ? "✓ SSH handshake · ✓ Authentication · ✗ Channel"
        : stage === "Session"
          ? "Connection ended · Reconnect to open a new session"
          : "";
  const auth =
    stage === "Authentication" &&
    /username|publickey|authentication failed|-18/i.test(message);
  const code = message.match(/(?:Session|SFTP)\(-?\d+\)/)?.[0];
  const hint = blocked
    ? "Fingerprint changed. Stop and verify it with your administrator."
    : auth
      ? site?.key
        ? "Verify the account and its authorized public key. Leave the passphrase empty for an unencrypted key. The server may not reveal which field failed."
        : "Check the account, password and permitted sign-in methods."
      : stage === "Connection"
        ? "Check the server address, port and SSH compatibility. No credentials were sent."
        : stage === "SFTP"
          ? "Check the path, permissions and available space."
          : "Check the details below before trying again.";
  const safe = [
    "CentSSH " + version,
    stage,
    code,
    site ? (site.key ? "SSH key" : "Password") : null,
    blocked ? "Host key changed" : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const [copied, set] = state(false);
  return (
    <div className="overlay diagnostic">
      <form onSubmit={(e) => e.preventDefault()} role="alertdialog">
        <h2>{blocked ? "Host key changed" : stage + " failed"}</h2>
        {site && (
          <p>
            {site.name} · {site.user}@{site.host}:{site.port}
          </p>
        )}
        {stage === "Authentication" && (
          <p>✓ TCP connection　✓ SSH handshake　✓ Host fingerprint accepted</p>
        )}
        {progress && <p>{progress}</p>}
        <p>{hint}</p>
        <details open>
          <summary>Technical details</summary>
          <pre>{message}</pre>
        </details>
        <div className="tools">
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(safe);
                set(true);
              } catch {
                alert(safe);
              }
            }}
          >
            {copied ? "Copied" : "Copy diagnostics"}
          </button>
          <aside />
          {site && <button onClick={edit}>Edit host</button>}
          <button onClick={dismiss}>Close</button>
          {site && !blocked && (
            <button className="primary" onClick={retry}>
              {stage === "Session" ? "Reconnect" : "Retry"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
function Health({ link, lost }) {
  const [elapsed, tick] = state(Math.floor((Date.now() - link.started) / 1000)),
    [ms, latency] = state(null);
  effect(() => {
    let alive = true,
      timer;
    const clock = setInterval(
      () => tick(Math.floor((Date.now() - link.started) / 1000)),
      1000,
    );
    async function ping() {
      try {
        const n = await call("ping", { id: link.id });
        if (alive) {
          latency(n);
          timer = setTimeout(ping, 20000);
        }
      } catch (e) {
        if (alive) lost(e);
      }
    }
    timer = setTimeout(ping, 20000);
    return () => {
      alive = false;
      clearInterval(clock);
      clearTimeout(timer);
    };
  }, []);
  return (
    <small>
      {ms == null ? "Connect " + (link.tcpMs ?? "—") : "SFTP " + ms} ms ·{" "}
      {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
    </small>
  );
}
function App() {
  const [picked, pick] = state(""),
    [mini, collapse] = state(false),
    [theme, setTheme] = state("graphite"),
    [lastLight, rememberLight] = state("soft"),
    [lastDark, rememberDark] = state("graphite"),
    search = useRef<HTMLInputElement>(null);
  const [env, E] = state<any>(),
    [sites, H] = state([]),
    [cfg, C] = state(defaults),
    [draft, B] = state(defaults),
    [page, G] = state("Hosts"),
    [q, Q] = state(""),
    [filter, F] = state("All hosts"),
    [edit, M] = state<any>(),
    [links, L] = state([]),
    [active, A] = state(""),
    [login, T] = state<any>(),
    [err, Z] = state<any>(null),
    [rename, renameTab] = state(null),
    [vertical, orient] = state(false),
    [busy, W] = state(false),
    [split, Y] = state(false);
  const fail = (e, stage = "Operation", site = null, mode = null) =>
      Z({ message: String(e), stage, site, mode }),
    current = links.find((l) => l.id === active);
  async function init(mode = "") {
    try {
      let v = await call("init", { mode });
      if (v?.saved) {
        let data = JSON.parse(v.saved);
        H(data.sites);
        collapse(!!data.mini);
        setTheme(
          [
            "system",
            ...Object.keys(lightStyles),
            ...Object.keys(darkStyles),
          ].includes(data.theme)
            ? data.theme
            : "graphite",
        );
        rememberLight(
          lightStyles[data.theme]
            ? data.theme
            : lightStyles[data.lastLight]
              ? data.lastLight
              : "soft",
        );
        rememberDark(
          darkStyles[data.lastDark]
            ? data.lastDark
            : darkStyles[data.theme]
              ? data.theme
              : "graphite",
        );
        C((config = { ...defaults, ...data.cfg }));
        B(config);
      }
      E(v);
    } catch (e) {
      fail(e);
    }
  }
  effect(() => {
    const timer = setTimeout(() => init(), 650);
    const unlisten = isTauri() && getCurrentWindow().onCloseRequested(event => {
      if (!canLeave(document, "Quit CentSSH?")) event.preventDefault();
    });
    return () => {
      clearTimeout(timer);
      if (unlisten) unlisten.then(stop => stop());
    };
  }, []);
  async function save(next = sites, opts = cfg, prefs = { theme, mini }) {
    await call("save", {
      data: JSON.stringify({
        sites: next,
        cfg: opts,
        lastLight: lightStyles[prefs.theme] ? prefs.theme : lastLight,
        lastDark: darkStyles[prefs.theme] ? prefs.theme : lastDark,
        ...prefs,
      }),
    });
    H(next);
    C((config = opts));
  }
  const replace = (v) =>
    save([v, ...sites.filter((x) => x.id !== v.id)]).catch(fail);
  const live = useRef(null);
  live.current = { links, sites, active };
  function source(l) {
    if (l.temporary) return l.quickSource;
    return live.current.sites.find((v) => v.id === l.siteId);
  }
  const closed = useRef(new Set());
  function lost(l, e) {
    if (closed.current.has(l.id)) return;
    if (document.querySelector('[data-session="' + l.id + '"] [data-dirty="true"]')) {
      closed.current.add(l.id);
      call("close", { id: l.id }).catch(() => {});
      L(old => old.map(v => v.id === l.id ? {...v, offline: true, mode: "SFTP"} : v));
      if (live.current.active === l.id) {
        G("SFTP");
        Y(false);
      }
    } else close(l.id);
    fail(e, "Session", source(l), l.mode);
  }
  function close(id) {
    closed.current.add(id);
    call("close", { id }).catch(fail);
    L((old) => old.filter((x) => x.id !== id));
    Y(false);
    A((old) => (old === id ? "" : old));
    if (live.current.active === id) G("Hosts");
  }
  async function connect(site, mode = site.mode) {
    const id = uid();
    W(true);
    Z("");
    try {
      let check = await call("probe", {
        id,
        host: site.host,
        port: site.port,
        temporary: !!site.temporary,
      });
      T({ id, site, mode, ...check });
    } catch (e) {
      fail(e, "Connection", site, mode);
    } finally {
      W(false);
    }
  }
  async function auth(e) {
    e.preventDefault();
    const { id, site, mode, fp } = login;
    let secret = e.target.secret.value,
      remember = !!e.target.remember?.checked,
      useSaved = !!e.target.useSaved?.checked;
    T(null);
    W(true);
    try {
      let home = await call("auth", {
        id,
        mode,
        fp,
        key: site.key,
        user: site.user,
        secret,
        remember,
        useSaved,
      });
      L((old) => [
        ...old,
        {
          ...site,
          siteId: site.id,
          quickSource: site.temporary ? site : undefined,
          started: Date.now(),
          tcpMs: login.tcpMs,
          id,
          mode,
          local: site.local || env.home,
          remote: site.remote || home,
        },
      ]);
      A(id);
      G(mode === "SFTP" ? "SFTP" : "Terminal");
      Y(false);
      if (!site.temporary)
        replace({
          ...site,
          last: Date.now(),
          history: [{ time: Date.now(), mode }, ...(site.history || [])].slice(
            0,
            5,
          ),
        });
    } catch (e) {
      close(id);
      fail(
        e,
        /^SFTP:|^Channel:/.test(String(e)) ? "Channel" : "Authentication",
        site,
        mode,
      );
    } finally {
      W(false);
    }
  }
  const tabs = {
    Hosts: Server,
    Terminal: SquareTerminal,
    SFTP: Folder,

    Transfers: ArrowLeftRight,
    Settings,
  };
  const supports = (l, name) =>
    l.mode === "Both" || l.mode === (name === "Terminal" ? "SSH" : "SFTP");
  const sessionPage = ["Terminal", "SFTP", "Transfers"].includes(page);
  const pageLinks = links.filter((l) => supports(l, page));
  function nav(name) {
    if (!["Hosts", "Settings"].includes(name)) {
      const match = [current, ...links].find((l) => l && supports(l, name));
      if (!match && name === "Transfers")
        return fail("Open an SFTP session to view transfers.");
      if (!match) return fail("Connect a host in " + name + " mode first.");
      A(match.id);
    }
    G(name);
    Y(false);
  }
  const visible = sites
    .filter(
      (v) =>
        (filter === "All hosts" ||
          (filter === "Favorites"
            ? v.fav
            : filter === "Recent"
              ? v.last
              : v.folder === filter || v.folder.startsWith(filter + "/"))) &&
        (v.name + " " + v.host).toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      filter === "Recent" ? b.last - a.last : a.name.localeCompare(b.name),
    );
  const host = visible.find((v) => v.id === picked) || visible[0];
  const folders = [
    ...new Set<string>(
      sites.flatMap((v) =>
        v.folder
          ? v.folder.split("/").map((_, i, a) => a.slice(0, i + 1).join("/"))
          : [],
      ),
    ),
  ];
  const [system, setSystem] = state(
    matchMedia("(prefers-color-scheme: light)").matches,
  );
  const light = !!lightStyles[theme] || (theme === "system" && system);
  effect(() => {
    applyTheme(
      theme === "system" ? (light ? lastLight : lastDark) : theme,
      light,
    );
  }, [light, theme, lastDark, lastLight]);
  effect(() => {
    const m = matchMedia("(prefers-color-scheme: light)");
    const change = () => setSystem(m.matches);
    m.addEventListener("change", change);
    return () => m.removeEventListener("change", change);
  }, []);
  effect(() => {
    function shortcut(e) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !(e.target instanceof Element && e.target.closest(".terminal-host")) &&
        !edit &&
        !login &&
        !(e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        e.preventDefault();
        G("Hosts");
        setTimeout(() => search.current?.focus(), 30);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [edit, login]);
  function appearance(t = theme, m = mini) {
    if (lightStyles[t]) rememberLight(t);
    if (darkStyles[t]) rememberDark(t);
    setTheme(t);
    collapse(m);
    save(sites, cfg, { theme: t, mini: m }).catch(fail);
  }
  function age(time) {
    if (!time) return "Never";
    const n = Math.floor((Date.now() - time) / 60000);
    return n < 1
      ? "Just now"
      : n < 60
        ? n + " min ago"
        : n < 1440
          ? Math.floor(n / 60) + " h ago"
          : new Date(time).toLocaleDateString();
  }
  async function restore() {
    try {
      let raw = await call("import");
      if (!raw) return;
      const list = JSON.parse(raw).map((x) => {
        let o = { ...blank };
        for (let k of ["name", "host", "user", "folder"])
          if (typeof x[k] === "string") o[k] = x[k];
        if (
          !o.host ||
          !o.name ||
          !Number.isInteger(x.port) ||
          x.port < 1 ||
          x.port > 65535
        )
          throw Error("Invalid site");
        return { ...o, port: x.port, id: uid() };
      });
      if (confirm("Import " + list.length + " sites?"))
        await save([...sites, ...list]);
    } catch (e) {
      fail(e);
    }
  }
  return (
    <>
      {err && (
        <Diagnostic
          error={err}
          dismiss={() => Z(null)}
          retry={() => {
            Z(null);
            connect(err.site, err.mode);
          }}
          edit={() => {
            M(err.site);
            Z(null);
          }}
        />
      )}
      {rename && (
        <div className="overlay">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = e.currentTarget.elements["title"].value.trim();
              if (name)
                L((old) =>
                  old.map((l) => (l.id === rename.id ? { ...l, name } : l)),
                );
              renameTab(null);
            }}
          >
            <h2>Rename tab</h2>
            <input name="title" required autoFocus defaultValue={rename.name} />
            <button className="primary">Rename</button>
            <button type="button" onClick={() => renameTab(null)}>
              Cancel
            </button>
          </form>
        </div>
      )}
      {!env ? (
        <div className="splash">
          <img src={logo} />
          <h1>
            CENT<span>SSH</span>
          </h1>
          SSH & SFTP Client
          {env === null ? (
            <>
              <h3>Choose where to store your sites</h3>
              <div className="bar">
                <button className="primary" onClick={() => init("Standard")}>
                  Standard · App data
                </button>
                <button onClick={() => init("Portable")}>
                  Portable · Data beside app
                </button>
              </div>
            </>
          ) : (
            <progress />
          )}
        </div>
      ) : (
        <>
          <header>
            <img src={logo} />
            <div className="cent-brand">
              CENT<span>SSH</span>
              <small>SSH &amp; SFTP Client</small>
            </div>

            <button
              title={mini ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => appearance(theme, !mini)}
            >
              {mini ? <ChevronsRight /> : <ChevronsLeft />}
            </button>
            <aside />
            <small>
              {current ? current.user + "@" + current.host : env.mode}
            </small>
          </header>
          <main
            className={
              (mini ? "mini" : "") + (page === "Transfers" ? " transfers" : "")
            }
          >
            <nav>
              {Object.entries(tabs)
                .filter(([n]) => n !== "Settings")
                .map(([n, I]) => (
                  <button
                    key={n}
                    title={n}
                    className={page === n ? "on" : ""}
                    onClick={() => nav(n)}
                  >
                    <I />
                    {!mini && n}
                  </button>
                ))}
              <div className="work">{!mini && "WORKSPACE"}</div>
              {["All hosts", "Favorites", "Recent", ...folders].map((n, i) => (
                <button
                  key={n}
                  title={n}
                  className={filter === n && page === "Hosts" ? "chosen" : ""}
                  onClick={() => {
                    F(n);
                    Q("");
                    G("Hosts");
                  }}
                >
                  {i === 0 ? (
                    <Server />
                  ) : i === 1 ? (
                    <Star />
                  ) : i === 2 ? (
                    <Clock />
                  ) : (
                    <i
                      style={{
                        background: ["#15c9a0", "#9467ed", "#398aff"][i % 3],
                      }}
                    />
                  )}
                  {!mini && n}
                </button>
              ))}
              <aside />
              <button
                title={light ? "Dark mode" : "Light mode"}
                onClick={() => appearance(light ? lastDark : lastLight)}
              >
                {light ? <Moon /> : <Sun />}
                {!mini && (light ? "Dark mode" : "Light mode")}
              </button>
              <button
                title="Settings"
                className={page === "Settings" ? "on" : ""}
                onClick={() => nav("Settings")}
              >
                <Settings />
                {!mini && "Settings"}
              </button>
            </nav>
            <article>
              {page === "Hosts" && (
                <div className="workspace">
                  <div className="listing">
                    <div className="heading">
                      <h2>{filter === "All hosts" ? "Hosts" : filter}</h2>
                      <small>{visible.length}</small>
                      <aside />
                      <button
                        className="quick"
                        onClick={() =>
                          M({ ...blank, temporary: true, mode: "SSH" })
                        }
                      >
                        <SquareTerminal /> Quick Connect
                      </button>
                      <button
                        className="primary"
                        onClick={() =>
                          M({
                            ...blank,
                            id: uid(),
                            folder: folders.includes(filter) ? filter : "",
                          })
                        }
                      >
                        <Plus /> New host
                      </button>
                    </div>
                    <div className="search">
                      <Search />
                      <input
                        ref={search}
                        value={q}
                        placeholder="Search hosts or IP"
                        onChange={(e) => Q(e.target.value)}
                      />
                      <kbd>Ctrl K</kbd>
                    </div>
                    <div className="results">
                      {!visible.length && (
                        <center>
                          <Server />
                          <h2>
                            {sites.length
                              ? "No matching hosts"
                              : "Add your first host"}
                          </h2>
                          <p>Save a site to open SSH, SFTP or both.</p>
                        </center>
                      )}
                      {visible.map((v) => (
                        <div
                          key={v.id}
                          className={"row " + (host === v ? "selected" : "")}
                        >
                          <button
                            title="Favorite"
                            onClick={() => replace({ ...v, fav: !v.fav })}
                          >
                            <Star fill={v.fav ? "gold" : "none"} />
                          </button>
                          <button
                            className="entry"
                            onClick={() => pick(v.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                connect(v);
                              }
                            }}
                            onDoubleClick={() => connect(v)}
                          >
                            <span
                              style={{
                                color: v.color,
                                background: v.color + "23",
                              }}
                            >
                              <Server />
                            </span>
                            <div>
                              <strong>{v.name}</strong>
                              <p>
                                {v.user}@{v.host}
                              </p>
                            </div>
                            <aside />
                            <small>{age(v.last)}</small>
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="tools">
                      <button onClick={restore}>
                        <Download /> Import sites
                      </button>
                      <button
                        onClick={() =>
                          call("export", {
                            data: JSON.stringify(
                              sites.map(
                                ({ name, host, port, user, folder }) => ({
                                  name,
                                  host,
                                  port,
                                  user,
                                  folder,
                                }),
                              ),
                              null,
                              2,
                            ),
                          }).catch(fail)
                        }
                      >
                        <Upload /> Export sites
                      </button>
                    </div>
                  </div>
                  {host && (
                    <div className="inspector">
                      <div className="tools">
                        <span className="tag">
                          {host.folder || "All hosts"}
                        </span>

                        <aside />
                        <button title="Edit" onClick={() => M(host)}>
                          <Pencil />
                        </button>
                        <button
                          title="Duplicate"
                          onClick={() =>
                            M({
                              ...host,
                              id: uid(),
                              name: host.name + " copy",
                              last: null,
                              history: [],
                            })
                          }
                        >
                          <Copy />
                        </button>
                        <button
                          title="Delete"
                          onClick={() =>
                            confirm("Delete " + host.name + "?") &&
                            save(sites.filter((x) => x !== host)).catch(fail)
                          }
                        >
                          <Trash2 />
                        </button>
                      </div>
                      <h2>{host.name}</h2>

                      <dl>
                        {Object.entries({
                          Address: host.host,
                          Username: host.user,
                          Port: host.port,
                          "Auth method": host.key ? "SSH Key" : "Password",
                        }).map(([n, v]) => (
                          <React.Fragment key={n}>
                            <dt>{n}</dt>
                            <dd>{String(v)}</dd>
                          </React.Fragment>
                        ))}
                      </dl>
                      <button
                        className="primary connect"
                        onClick={() => connect(host, "SSH")}
                      >
                        <SquareTerminal /> Connect SSH
                      </button>
                      <div className="tools secondary">
                        <button onClick={() => connect(host, "SFTP")}>
                          <Folder /> SFTP
                        </button>
                        <button onClick={() => connect(host, "Both")}>
                          <Columns2 /> SSH + SFTP
                        </button>
                      </div>
                      {host.note && <p>{host.note}</p>}
                      <h3>Recent activity</h3>
                      {host.history?.length ? (
                        host.history.map((h) => (
                          <p className="activity" key={h.time}>
                            <Clock />
                            {age(h.time)}
                            <aside />
                            {h.mode}
                          </p>
                        ))
                      ) : (
                        <p>
                          {host.last ? age(host.last) : "No connections yet"}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
              {page === "Settings" && (
                <>
                  <h2>Settings</h2>
                  <small>CentSSH {version} · SSH &amp; SFTP Client</small>
                  <section className="scroll">
                    <label>
                      Appearance
                      <select
                        value={theme}
                        onChange={(e) => appearance(e.target.value)}
                      >
                        <option value="system">System</option>
                        {Object.entries(darkStyles).map(([k, [name]]) => (
                          <option value={k} key={k}>
                            {name}
                          </option>
                        ))}
                        {Object.entries(lightStyles).map(([k, [name]]) => (
                          <option value={k} key={k}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p>Changes apply immediately</p>
                    <h3>Terminal</h3>
                    <label>
                      Color scheme
                      <select
                        value={draft.palette}
                        onChange={(e) =>
                          B({ ...draft, palette: e.target.value })
                        }
                      >
                        {terminalNames.map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <pre
                      className="term-preview"
                      style={{
                        background: colors(draft.palette).background,
                        color: colors(draft.palette).foreground,
                        fontFamily: draft.fontFamily,
                        fontSize: draft.fontSize,
                      }}
                    >
                      <span style={{ color: colors(draft.palette).green }}>
                        demo@example
                      </span>
                      :~$ ls{"\n"}
                      <span style={{ color: colors(draft.palette).blue }}>
                        projects/ config/
                      </span>{" "}
                      README.md{"\n"}demo@example:~$ ▋
                    </pre>
                    {Object.entries(draft)
                      .filter(([k]) => k !== "palette")
                      .map(([k, v]) => (
                        <label key={k}>
                          {k}
                          {k === "cursorStyle" ? (
                            <select
                              value={String(v)}
                              onChange={(e) =>
                                B({
                                  ...draft,
                                  cursorStyle: e.target.value as any,
                                })
                              }
                            >
                              {["block", "bar", "underline"].map((x) => (
                                <option key={x}>{x}</option>
                              ))}
                            </select>
                          ) : typeof v === "boolean" ? (
                            <input
                              type="checkbox"
                              checked={v}
                              onChange={(e) =>
                                B({ ...draft, [k]: e.target.checked })
                              }
                            />
                          ) : (
                            <input
                              type={typeof v === "number" ? "number" : "text"}
                              value={String(v)}
                              onChange={(e) =>
                                B({
                                  ...draft,
                                  [k]:
                                    typeof v === "number"
                                      ? +e.target.value
                                      : e.target.value,
                                })
                              }
                            />
                          )}
                        </label>
                      ))}

                    <div className="bar">
                      {env.dir}
                      <aside />
                      <button onClick={() => B(cfg)}>Reset</button>
                      <button
                        className="primary"
                        onClick={() =>
                          draft.fontSize >= 8 &&
                          draft.fontSize <= 64 &&
                          draft.scrollback >= 0 &&
                          draft.scrollback <= 100000
                            ? save(sites, draft)
                                .then(() => G("Hosts"))
                                .catch(fail)
                            : fail("Font 8–64, scrollback 0–100000")
                        }
                      >
                        Save changes
                      </button>
                    </div>
                  </section>
                </>
              )}
              {sessionPage && pageLinks.length > 0 && (
                <div className="bar">
                  {pageLinks.map((l) => (
                    <div
                      className="bar tab"
                      key={l.id}
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData("application/x-centssh", l.id)
                      }
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        const id = e.dataTransfer.getData(
                          "application/x-centssh",
                        );
                        L((old) => {
                          const list = [...old],
                            i = list.findIndex((v) => v.id === id),
                            j = list.findIndex((v) => v.id === l.id);
                          if (i >= 0 && j >= 0)
                            list.splice(j, 0, ...list.splice(i, 1));
                          return list;
                        });
                      }}
                    >
                      <button
                        className={active === l.id ? "on" : ""}
                        onClick={() => {
                          A(l.id);
                          Y(false);
                        }}
                      >
                        {l.name}
                        {l.offline ? " · Offline" : l.temporary ? " · Temporary" : ""}
                      </button>
                      <button title="Rename tab" onClick={() => renameTab(l)}>
                        <Pencil />
                      </button>
                      <button
                        title="Duplicate session"
                        disabled={!source(l)}
                        onClick={() => connect(source(l), l.mode)}
                      >
                        <Copy />
                      </button>
                      <button
                        title={
                          l.mode === "Both"
                            ? "Disconnect SSH and SFTP"
                            : "Disconnect"
                        }
                        onClick={() => {
                          const root = document.querySelector('[data-session="' + l.id + '"]');
                          if (root && !canLeave(root, "Close this session?")) return;
                          if (
                            l.mode !== "Both" ||
                            confirm(
                              "Disconnect both SSH and SFTP for " +
                                l.name +
                                "?",
                            )
                          )
                            close(l.id);
                        }}
                      >
                        <X />
                      </button>
                    </div>
                  ))}
                  <aside />
                  {current?.mode === "Both" && (
                    <button
                      className="on"
                      onClick={() =>
                        nav(page === "Terminal" ? "SFTP" : "Terminal")
                      }
                    >
                      {page === "Terminal" ? (
                        <>
                          <Folder /> SFTP
                        </>
                      ) : (
                        <>
                          <SquareTerminal /> Terminal
                        </>
                      )}
                    </button>
                  )}
                  {page === "SFTP" && (
                    <button onClick={() => nav("Transfers")}>
                      <ArrowLeftRight /> Transfers
                    </button>
                  )}
                  {page === "Transfers" && (
                    <button onClick={() => nav("SFTP")}>
                      <Folder /> SFTP
                    </button>
                  )}
                  {page === "Terminal" &&
                    links.filter((l) => l.mode !== "SFTP").length > 1 && (
                      <>
                        <button
                          onClick={() => {
                            Y(!split);
                            orient(false);
                          }}
                        >
                          {split ? "Single" : "Split ↔"}
                        </button>
                        <button
                          onClick={() => {
                            Y(true);
                            orient(true);
                          }}
                        >
                          Split ↕
                        </button>
                      </>
                    )}
                </div>
              )}
              <div
                className="panels"
                style={{
                  flexDirection:
                    page === "Terminal" && split && vertical ? "column" : "row",
                  display: ["Hosts", "Settings"].includes(page)
                    ? "none"
                    : "flex",
                }}
              >
                {links.map((l) => (
                  <div
                    className="session"
                    data-session={l.id}
                    key={l.id}
                    style={{
                      display:
                        active === l.id ||
                        (page === "Terminal" && split && l.mode !== "SFTP")
                          ? "flex"
                          : "none",
                    }}
                  >
                    {l.mode !== "SSH" && (
                      <div
                        className="unit"
                        style={{
                          display: ["SFTP", "Transfers"].includes(page)
                            ? "flex"
                            : "none",
                        }}
                      >
                        <Files link={l} fail={(e) => fail(e, "SFTP")} />
                      </div>
                    )}
                    {l.mode !== "SFTP" && (
                      <div
                        className="unit"
                        style={{
                          display: page === "Terminal" ? "flex" : "none",
                        }}
                      >
                        <Shell
                          choose={(palette) => {
                            B((old) => ({ ...old, palette }));
                            save(sites, { ...cfg, palette }).catch(fail);
                          }}
                          id={l.id}
                          cfg={cfg}
                          fail={(e) => lost(l, e)}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </article>
          </main>
          <footer style={{ display: current ? "flex" : "none" }}>
            {links.map((l) => (
              <div key={l.id} hidden={active !== l.id}>
                {l.offline ? "Offline" : <Health link={l} lost={(e) => lost(l, e)} />}
              </div>
            ))}
            {env.mode}　·　
            {current ? current.host + ":" + current.port + "　 UTF-8" : "Ready"}
          </footer>
          {edit && (
            <div className="overlay">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (
                    (!edit.temporary && !edit.name.trim()) ||
                    !edit.host.trim() ||
                    !edit.user.trim()
                  )
                    return fail(
                      edit.temporary
                        ? "Host and username required"
                        : "Name, host and username required",
                    );
                  if (edit.temporary) {
                    M(null);
                    await connect({
                      ...edit,
                      name: edit.host.trim(),
                      host: edit.host.trim(),
                      user: edit.user.trim(),
                    });
                    return;
                  }
                  await replace(edit);
                  pick(edit.id);
                  M(null);
                  F("All hosts");
                  Q("");
                }}
              >
                <h2>{edit.temporary ? "Quick Connect" : "Site details"}</h2>
                {edit.temporary && (
                  <p>
                    Temporary session. No saved site, credentials or history.
                  </p>
                )}
                {Object.keys(blank)
                  .filter((k) =>
                    edit.temporary
                      ? ["host", "port", "user", "key", "mode"].includes(k)
                      : k !== "fav",
                  )
                  .map((k) => (
                    <label key={k}>
                      {(
                        {
                          key: "Key path (blank for password)",
                          folder: "Folder (team/project)",
                          mode: "Open with",
                        } as any
                      )[k] || k}
                      {k === "mode" ? (
                        <select
                          value={edit.mode}
                          onChange={(e) => M({ ...edit, mode: e.target.value })}
                        >
                          {["Both", "SSH", "SFTP"].map((m) => (
                            <option key={m} value={m}>
                              {m === "Both" ? "SSH + SFTP (separate pages)" : m}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          autoComplete="off"
                          autoFocus={edit.temporary && k === "host"}
                          required={["name", "host", "user", "port"].includes(
                            k,
                          )}
                          type={
                            k === "port"
                              ? "number"
                              : k === "color"
                                ? "color"
                                : "text"
                          }
                          min={1}
                          max={65535}
                          value={edit[k]}
                          onChange={(e) =>
                            M({
                              ...edit,
                              [k]:
                                k === "port" ? +e.target.value : e.target.value,
                            })
                          }
                        />
                      )}
                      {k === "key" && (
                        <button
                          type="button"
                          onClick={async () =>
                            M({ ...edit, key: (await call("key")) || edit.key })
                          }
                        >
                          …
                        </button>
                      )}
                    </label>
                  ))}
                <div className="bar">
                  <aside />
                  <button type="button" onClick={() => M(null)}>
                    Cancel
                  </button>
                  <button className="primary">
                    {edit.temporary ? "Continue" : "Save site"}
                  </button>
                </div>
              </form>
            </div>
          )}
          {login && (
            <div className="overlay">
              <form onSubmit={auth}>
                <h2>{login.new ? "Verify host key" : "Sign in"}</h2>
                {login.site.user}@{login.site.host}:{login.site.port}
                <pre>{login.fp}</pre>
                <p>
                  {login.hostKey} · {login.kex}
                </p>
                {login.new && (
                  <p>
                    Compare this fingerprint with the server administrator
                    before trusting it.
                  </p>
                )}
                <label>
                  {login.site.key ? "Key passphrase" : "Password"}
                  <input
                    autoFocus
                    name="secret"
                    type="password"
                    autoComplete="off"
                  />
                </label>
                {!login.site.temporary && !login.site.key && (
                  <>
                    <label>
                      Remember in OS credential store
                      <input type="checkbox" name="remember" />
                    </label>
                    {!login.new && (
                      <>
                        <label>
                          Use saved password
                          <input type="checkbox" name="useSaved" />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            call("forget", {
                              id: login.id,
                              user: login.site.user,
                            })
                              .then(() => alert("Removed"))
                              .catch(fail)
                          }
                        >
                          Forget password
                        </button>
                      </>
                    )}
                  </>
                )}
                <div className="bar">
                  <aside />
                  <button
                    type="button"
                    onClick={() => {
                      close(login.id);
                      T(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button className="primary">
                    {login.new
                      ? login.site.temporary
                        ? "Trust once & connect"
                        : "Trust and connect"
                      : "Connect"}
                  </button>
                </div>
              </form>
            </div>
          )}
          {busy && <div className="overlay">Connecting…</div>}
        </>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
