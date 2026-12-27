import React, { useEffect, useState, useRef, lazy, Suspense } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Activity, X, Save, Monitor, Server } from "lucide-react";
const call = (op: string, a: any): Promise<any> => invoke("call", { op, a });
const Editor = lazy(() => import("./textEditor"));
const rate = (n: number) =>
  n >= 1048576
    ? (n / 1048576).toFixed(1) + " MiB/s"
    : Math.round(n / 1024) + " KiB/s";
export function MonitorPanel({ id }) {
  const [enabled, toggle] = useState(false),
    [sample, set] = useState<any>(null),
    [error, fail] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let running = true,
      previous = null,
      timer;
    async function poll() {
      try {
        const v = await call("monitor", { id });
        if (!running) return;
        const dt = v.uptime - previous?.uptime,
          total = v.total - previous?.total;
        const valid = dt > 0 && total > 0;
        set({
          ...v,
          cpu: valid
            ? Math.min(
                100,
                Math.max(0, 100 * (1 - (v.idle - previous.idle) / total)),
              )
            : null,
          traffic:
            valid && v.rx >= previous.rx && v.tx >= previous.tx
              ? "↓ " +
                rate((v.rx - previous.rx) / dt) +
                "  ↑ " +
                rate((v.tx - previous.tx) / dt)
              : "Sampling…",
        });
        previous = v;
        timer = setTimeout(poll, 5000);
      } catch (e) {
        if (running) {
          fail(String(e));
          toggle(false);
        }
      }
    }
    poll();
    return () => {
      running = false;
      clearTimeout(timer);
    };
  }, [id, enabled]);
  return (
    <>
      {enabled && (
        <div className="metrics">
          {sample ? (
            <>
              {["cpu", "ram", "disk"].map((k) => (
                <div key={k}>
                  {k === "disk" ? "Disk /" : k.toUpperCase()}{" "}
                  <b>{sample[k] == null ? "—" : Math.round(sample[k]) + "%"}</b>
                  <progress value={sample[k] || 0} max={100} />
                </div>
              ))}
              <div>{sample.traffic}</div>
              <div>
                Up {Math.floor(sample.uptime / 86400)}d{" "}
                {Math.floor(sample.uptime / 3600) % 24}h{" "}
                {Math.floor(sample.uptime / 60) % 60}m
              </div>
            </>
          ) : (
            "Reading Linux metrics…"
          )}
        </div>
      )}
      {error && (
        <button className="monitor-error" onClick={() => fail("")}>
          {error} ×
        </button>
      )}
      <button
        title="Linux monitoring • read /proc and disk usage every 5 seconds"
        aria-pressed={enabled}
        onClick={() => {
          fail("");
          set(null);
          toggle(!enabled);
        }}
      >
        <Activity />
        {enabled ? "Stop monitoring" : "Monitor"}
      </button>
    </>
  );
}

export function DocumentTabs({ id, request, fail, offline }) {
  const [docs, update] = useState([]),
    [active, focus] = useState(""),
    [saving, busy] = useState(false);
  const doc = docs.find((v) => v.key === active);
  const pending = useRef(new Set());
  const dirty = docs.some((d) => d.text !== d.original);
  useEffect(() => {
    if (!dirty) return;
    function guard(e) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  useEffect(() => {
    if (!request) return;
    const { path, remote } = request,
      key = JSON.stringify([remote, path]);
    if (docs.some((d) => d.key === key)) {
      focus(key);
      return;
    }
    if (pending.current.has(key)) return;
    pending.current.add(key);
    call("text", { id, path, remote })
      .then((text) => {
        update((old) => [
          ...old,
          { key, path, remote, text, original: text, name: request.name },
        ]);
        focus(key);
      })
      .catch(fail)
      .finally(() => pending.current.delete(key));
  }, [request]);
  async function save() {
    if (offline || !doc || saving || doc.text === doc.original) return;
    if (
      !confirm(
        "Replace " + (doc.remote ? "remote" : "local") + " file?\n" + doc.path,
      )
    )
      return;
    busy(true);
    try {
      await call("edit_text", {
        id,
        path: doc.path,
        remote: doc.remote,
        original: doc.original,
        text: doc.text,
      });
      update((old) =>
        old.map((v) => (v.key === doc.key ? { ...v, original: doc.text } : v)),
      );
    } catch (e) {
      fail(e);
    } finally {
      busy(false);
    }
  }
  if (!docs.length) return null;
  return (
    <section
      className={"documents " + (doc ? "editing" : "")}
      data-dirty={dirty}
      onKeyDownCapture={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          e.stopPropagation();
          save();
        }
      }}
    >
      <div className="bar">
        <button onClick={() => focus("")}>Files</button>
        {docs.map((d) => (
          <React.Fragment key={d.key}>
            <button
              className={d === doc ? "on" : ""}
              title={d.path}
              onClick={() => focus(d.key)}
            >
              {d.remote ? <Server /> : <Monitor />}
              {d.name}
              {d.text !== d.original ? " •" : ""}
            </button>
            <button
              title="Close file"
              disabled={saving}
              onClick={() => {
                if (
                  d.text !== d.original &&
                  !confirm("Discard changes to " + d.name + "?")
                )
                  return;
                update((old) => old.filter((v) => v.key !== d.key));
                if (d === doc) focus("");
              }}
            >
              <X />
            </button>
          </React.Fragment>
        ))}
      </div>
      {doc && (
        <>
          <div className="bar">
            <code>
              {doc.remote ? "Remote" : "Local"} · {doc.path}
            </code>
            <aside />
            UTF-8
            {offline && <button onClick={() => navigator.clipboard.writeText(doc.text).catch(fail)}>Copy text</button>}
            <button
              className="primary"
              onClick={save}
              disabled={offline || saving || doc.original === doc.text}
            >
              <Save />
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
          <Suspense fallback={<p>Loading editor…</p>}>
            <Editor
              key={doc.key}
              doc={doc}
              change={(text) =>
                update((old) =>
                  old.map((v) => (v.key === active ? { ...v, text } : v)),
                )
              }
            />
          </Suspense>
        </>
      )}
    </section>
  );
}
