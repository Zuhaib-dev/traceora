import { existsSync } from "node:fs";
import { basename } from "node:path";

const applications = {
  code: "Visual Studio Code",
  cursor: "Cursor",
  "antigravity-ide": "Antigravity IDE",
  windsurf: "Windsurf",
  "code-insiders": "Visual Studio Code - Insiders",
  codium: "VSCodium",
  zed: "Zed",
  webstorm: "WebStorm",
  idea: "IntelliJ IDEA",
  subl: "Sublime Text",
};
export type EditorName = keyof typeof applications;
export function isEditor(value: string): value is EditorName {
  return Object.prototype.hasOwnProperty.call(applications, value);
}

export function detectEditor(env: NodeJS.ProcessEnv): EditorName | undefined {
  // VS Code forks share TERM_PROGRAM=vscode. Prefer app-specific integrated terminal hints.
  const hints = [
    env.VSCODE_GIT_ASKPASS_MAIN,
    env.VSCODE_GIT_ASKPASS_NODE,
    env.GIT_ASKPASS,
    env.VSCODE_IPC_HOOK_CLI,
    env.__CFBundleIdentifier,
    env.TERM_PROGRAM,
    env.TERMINAL_EMULATOR,
  ]
    .join(" ")
    .toLowerCase();
  if (hints.includes("antigravity")) return "antigravity-ide";
  if (hints.includes("cursor") || env.CURSOR_TRACE_ID) return "cursor";
  if (hints.includes("windsurf")) return "windsurf";
  if (hints.includes("codium")) return "codium";
  if (hints.includes("insiders")) return "code-insiders";
  if (hints.includes("webstorm")) return "webstorm";
  if (hints.includes("intellij")) return "idea";
  if (hints.includes("zed") || env.ZED_TERM) return "zed";
  if (hints.includes("sublime")) return "subl";
  if (
    hints.includes("vscode") ||
    hints.includes("visual studio code") ||
    env.VSCODE_IPC_HOOK_CLI
  )
    return "code";
  for (const preference of [env.VISUAL, env.EDITOR]) {
    if (!preference) continue;
    const binary = basename(preference.split(/\s+/)[0]);
    if (isEditor(binary)) return binary;
  }
}

export function editorCommands(
  file: string,
  line: number,
  column: number,
  selected?: EditorName,
  env = process.env,
  platform = process.platform,
) {
  const choice = env.TRACEORA_EDITOR || selected || detectEditor(env);
  const commands: Array<[string, string[]]> = [];
  for (const exe of choice
    ? [choice]
    : [
        "code",
        "cursor",
        "antigravity-ide",
        "windsurf",
        "zed",
        "webstorm",
        "idea",
        "subl",
      ]) {
    const name = basename(exe)
      .replace(/(?:64)?\.exe$/i, "")
      .toLowerCase();
    const location = file + ":" + line + ":" + column;
    const args =
      name === "webstorm" || name === "idea"
        ? ["--line", String(line), "--column", String(column), file]
        : name === "zed" || name === "subl"
          ? [location]
          : ["--goto", location];
    commands.push([exe, args]);
    if (platform === "darwin" && isEditor(exe)) {
      const app = applications[exe];
      const bundled =
        "/Applications/" + app + ".app/Contents/Resources/app/bin/" + exe;
      if (existsSync(bundled)) commands.push([bundled, args]);
      if (exe === "antigravity-ide") commands.push(["antigravity", args]);
      commands.push(["open", ["-a", app, "--args", ...args]]);
    }
  }
  return commands;
}
