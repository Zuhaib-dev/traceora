import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  realpathSync,
  readFileSync,
  writeFileSync,
  rmSync,
  mkdirSync,
  symlinkSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve, dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
function fixture(t) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), "tr setup ")));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  function call(...args) {
    const r = spawnSync(
      process.execPath,
      [resolve("scripts/traceora.mjs"), "mcp", ...args],
      {
        cwd,
        encoding: "utf8",
        env: {
          HOME: cwd,
          CODEX_HOME: join(cwd, ".codex"),
          TMPDIR: tmpdir(),
          PATH: process.env.PATH,
          TRACEORA_READER: "NEVER-PRINT",
        },
      },
    );
    assert.doesNotMatch(r.stdout + r.stderr, /NEVER-PRINT/);
    return r;
  }
  return { cwd, call };
}
for (const [name, path, group] of [
  ["codex", ".codex/config.toml"],
  ["cursor", ".cursor/mcp.json", "mcpServers"],
  ["claude", ".mcp.json", "mcpServers"],
  ["vscode", ".vscode/mcp.json", "servers"],
  ["windsurf", ".codeium/windsurf/mcp_config.json", "mcpServers"],
])
  test(
    name +
      " detects, previews, verifies, preserves unrelated settings and removes",
    (t) => {
      const { cwd, call } = fixture(t),
        file = join(cwd, path);
      mkdirSync(dirname(file), { recursive: true });
      const before = group
        ? `{\n${name === "vscode" ? "// retained\n" : ""}"${group}":{"other":{"command":"keep"}}}`
        : '# keep\n[mcp_servers.other]\ncommand="keep"\n';
      writeFileSync(file, before);
      const read = () => readFileSync(file, "utf8");
      const cmd = (action, ...flags) =>
        call(action, "--client", name, "--demo", ...flags);
      assert.match(call("list").stdout, new RegExp(name + " · detected"));
      assert.match(cmd("setup").stdout, /Preview only/);
      assert.equal(read(), before);
      assert.equal(cmd("doctor").status, 1);
      assert.match(cmd("setup", "--apply").stdout, /Saved/);
      const saved = read();
      assert.match(saved, /traceora-demo/);
      assert.doesNotMatch(saved, /NEVER-PRINT|TRACEORA_READER/);
      assert.match(cmd("doctor").stdout, /Verified 8/);
      assert.match(cmd("setup", "--apply").stdout, /Already configured/);
      assert.equal(read(), saved);
      assert.match(cmd("remove", "--apply").stdout, /Saved/);
      assert.doesNotMatch(read(), /traceora-demo/);
      assert.match(read(), /keep/);
      if (!group) assert.equal(read(), before);
      if (name === "vscode") assert.match(read(), /retained/);
    },
  );
test("reject conflicts, malformed settings, duplicate keys, linked files and invalid reports", (t) => {
  const { cwd, call } = fixture(t);
  const file = join(cwd, ".mcp.json");
  const cmd = (...flags) =>
    call("setup", "--client", "claude", "--apply", ...flags);
  assert.equal(cmd("--report", "missing.json").status, 1);
  assert.equal(existsSync(file), false);
  for (const text of [
    "{",
    "[1]",
    '{"mcpServers":{},"mcpServers":{}}',
    '{"mcpServers":{"traceora":{"command":"other"}}}',
  ]) {
    writeFileSync(file, text);
    assert.equal(cmd().status, 1);
    assert.equal(readFileSync(file, "utf8"), text);
  }
  const target = join(cwd, "target");
  writeFileSync(target, "{}");
  symlinkSync(target, join(cwd, ".cursor"));
  assert.equal(call("setup", "--client", "cursor", "--apply").status, 1);
  assert.equal(readFileSync(target, "utf8"), "{}");
  assert.equal(
    call("setup", "--client", "vscode", "--demo", "--report", "x").status,
    1,
  );
});
test("live entry launches project-bound MCP without secrets and coexists with reports", (t) => {
  const { cwd, call } = fixture(t);
  const args = ["--client", "codex", "--apply"];
  assert.equal(call("setup", ...args).status, 0);
  assert.equal(
    call(
      "setup",
      ...args,
      "--report",
      resolve("compatibility/0.5.2/checkout.json"),
    ).status,
    0,
  );
  const config = readFileSync(join(cwd, ".codex/config.toml"), "utf8");
  assert.ok(
    config.includes(cwd) &&
      config.includes("--connect") &&
      config.includes("--report"),
  );
  assert.doesNotMatch(config, /TRACEORA_READER|NEVER-PRINT/);
});
