import { expect, it } from "vitest";
import { detectEditor, editorCommands, isEditor } from "../src/editor";
it.each([
  ["Cursor", "cursor"],
  ["Antigravity IDE", "antigravity-ide"],
  ["Windsurf", "windsurf"],
  ["Visual Studio Code", "code"],
])("recognizes %s even with vscode TERM_PROGRAM", (app, expected) => {
  expect(
    detectEditor({
      TERM_PROGRAM: "vscode",
      VSCODE_GIT_ASKPASS_MAIN:
        "/Applications/" + app + ".app/Contents/Resources/app/extensions/git",
    }),
  ).toBe(expected);
});
it("prefers the developer override, then the selected IDE, then detection", () => {
  const file = "/my app/main.ts";
  expect(
    editorCommands(file, 4, 5, "code", { TRACEORA_EDITOR: "/bin/custom" })[0],
  ).toEqual(["/bin/custom", ["--goto", file + ":4:5"]]);
  expect(
    editorCommands(file, 4, 5, "webstorm", { TERM_PROGRAM: "vscode" })[0],
  ).toEqual(["webstorm", ["--line", "4", "--column", "5", file]]);
  expect(
    editorCommands(file, 4, 5, undefined, { VISUAL: "zed --wait" })[0],
  ).toEqual(["zed", [file + ":4:5"]]);
  expect(detectEditor({ EDITOR: "unknown-editor" })).toBeUndefined();
  expect(isEditor("constructor")).toBe(false);
  expect(isEditor("/bin/custom")).toBe(false);
});
