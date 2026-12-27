import type { ITheme } from "@xterm/xterm";
export const darkStyles = {
  graphite: [
    "Graphite Dark",
    "#0d1117",
    "#151a21",
    "#20262f",
    "#303741",
    "#253243",
    "#aab5c4",
    "#2c61bc",
  ],
  midnight: [
    "Midnight Black",
    "#090d15",
    "#0e141f",
    "#171f2d",
    "#202b3e",
    "#19283c",
    "#a3b2c9",
    "#2454af",
  ],
  carbon: [
    "Carbon Dark",
    "#121212",
    "#1d1d1d",
    "#262626",
    "#353535",
    "#303133",
    "#b7b7b7",
    "#345ca5",
  ],
  obsidian: [
    "Obsidian Blue",
    "#0b1020",
    "#121a30",
    "#1a233d",
    "#283350",
    "#253253",
    "#afbad4",
    "#3658b7",
  ],
};
export const lightStyles = {
  arctic: [
    "Arctic White",
    "#f9fbfe",
    "#ffffff",
    "#f1f5fa",
    "#dfe6ed",
    "#e9f2ff",
    "#526478",
    "#1662c9",
  ],
  soft: [
    "Soft Gray",
    "#edeff2",
    "#fcfcfd",
    "#e4e7eb",
    "#d9dde4",
    "#e1e8f1",
    "#57616f",
    "#365e9d",
  ],
  light: [
    "Porcelain Blue",
    "#edf6ff",
    "#fcfeff",
    "#dfedfb",
    "#cfdfef",
    "#dceeff",
    "#4d6783",
    "#1266bd",
  ],
  ivory: [
    "Warm Ivory",
    "#f5f1ea",
    "#fffdf8",
    "#eee8de",
    "#e3dccf",
    "#e6ebea",
    "#695f55",
    "#365d78",
  ],
};
export function applyTheme(key: string, light: boolean) {
  const root = document.documentElement;
  root.dataset.theme = light ? "light" : "dark";
  const [name, bg, panel, raised, line, pick, muted, blue] = light
    ? lightStyles[key] || lightStyles.soft
    : darkStyles[key] || darkStyles.graphite;
  const vars = {
    "--bg": bg,
    "--panel": panel,
    "--raised": raised,
    "--line": line,
    "--pick": pick,
    "--muted": muted,
    "--sky": blue,
    "--hover": raised,
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.style.setProperty("--accent", light ? blue : "#90a9ce");
}
const presets = {
  "Classic CMD": ["#0c0c0c", "#cccccc", "#16c60c", "#61a8ff", "#61d6d6"],
  Graphite: ["#101318", "#e3e6eb", "#89c599", "#89adf0", "#8dc9c3"],
  Midnight: ["#030916", "#e1edff", "#69dea0", "#80aaff", "#70d6ee"],
  Paper: ["#fafafa", "#242934", "#196532", "#164fb3", "#006568"],
  "Green CRT": ["#06100b", "#8fea9b", "#9af6ac", "#7edfc0", "#b3fbd2"],
  Amber: ["#120e07", "#ffcc78", "#e6d690", "#f7b665", "#ffdc9b"],
};
export const terminalNames = Object.keys(presets);
export function colors(name: string): ITheme {
  const [background, foreground, green, blue, cyan] =
    presets[name] || presets["Classic CMD"];
  const paper = name === "Paper";
  return {
    background,
    foreground,
    cursor: foreground,
    cursorAccent: background,
    selectionBackground: paper ? "#285ec643" : "#bcd7ff44",
    black: paper ? "#20212a" : "#101010",
    brightBlack: paper ? "#596376" : "#92999f",
    white: paper ? "#646972" : "#dbdbdb",
    brightWhite: paper ? "#454950" : "#ffffff",
    green,
    blue,
    cyan,
    brightGreen: green,
    brightBlue: blue,
    brightCyan: cyan,
    red: paper ? "#ac2734" : "#f87b78",
    brightRed: paper ? "#aa1932" : "#ff928a",
    yellow: paper ? "#805000" : "#e9c766",
    brightYellow: paper ? "#835000" : "#fff08a",
    magenta: paper ? "#853684" : "#d596d8",
    brightMagenta: paper ? "#90228f" : "#efaffe",
  };
}
