import React, { useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { json } from "@codemirror/lang-json";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { yaml } from "@codemirror/lang-yaml";
import { StreamLanguage } from "@codemirror/language";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { EditorState } from "@codemirror/state";
function language(name: string) {
  switch (name.toLowerCase().split(".").pop()) {
    case "js":
    case "jsx":
    case "ts":
    case "tsx":
      return javascript({ jsx: true, typescript: name.includes(".ts") });
    case "py":
      return python();
    case "json":
      return json();
    case "html":
      return html();
    case "css":
      return css();
    case "yaml":
    case "yml":
      return yaml();
    case "bash":
    case "sh":
      return StreamLanguage.define(shell);
    default:
      return [];
  }
}
export default function TextEditor({ doc, change }) {
  const extensions = useMemo(
    () => [
      language(doc.name),
      EditorState.lineSeparator.of(
        doc.original.includes("\r\n") ? "\r\n" : "\n",
      ),
    ],
    [doc.name],
  );
  return (
    <CodeMirror
      className="code-edit"
      height="100%"
      value={doc.text}
      extensions={extensions}
      theme={
        document.documentElement.dataset.theme === "light" ? "light" : "dark"
      }
      onChange={change}
    />
  );
}
