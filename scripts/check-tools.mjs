import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
  readdirSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { releasePackages } from "./release-packages.mjs";
import assert from "node:assert/strict";
const cwd = realpathSync(mkdtempSync(join(tmpdir(), "tr-packed-")));
try {
  execFileSync("pnpm", [
    "--filter",
    "@traceora/mcp",
    "--filter",
    "@traceora/cli",
    "pack",
    "--pack-destination",
    cwd,
  ]);
  const { version, tools } = releasePackages();
  const dependencies = {};
  for (const file of readdirSync(cwd).filter((f) => f.endsWith(".tgz"))) {
    const manifest = JSON.parse(
      execFileSync("tar", ["-xOf", file, "package/package.json"], { cwd }),
    );
    assert.ok(tools.some((t) => t.name === manifest.name));
    assert.equal(manifest.version, version);
    if (manifest.name === "@traceora/cli")
      assert.equal(manifest.dependencies["@traceora/mcp"], version);
    assert.doesNotMatch(JSON.stringify(manifest), /workspace:/);
    const names = execFileSync("tar", ["-tf", file], { cwd, encoding: "utf8" })
      .trim()
      .split("\n");
    for (const path of [...Object.values(manifest.bin), "README.md", "LICENSE"])
      assert.ok(names.includes("package/" + path), path);
    const markdown = execFileSync("tar", ["-xOf", file, "package/README.md"], {
      cwd,
      encoding: "utf8",
    });
    assert.equal(
      markdown,
      readFileSync(
        join("tools", manifest.name.split("/")[1], "README.md"),
        "utf8",
      ),
    );
    assert.ok(
      markdown.includes("v" + version) && markdown.includes(manifest.homepage),
    );
    assert.ok(markdown.startsWith("# " + manifest.name));
    dependencies[manifest.name] = "file:./" + file;
  }
  assert.equal(Object.keys(dependencies).length, 2);
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({ name: "test-tools", private: true, dependencies }),
  );
  writeFileSync(
    join(cwd, "pnpm-workspace.yaml"),
    "overrides:\n  '@traceora/mcp': '" + dependencies["@traceora/mcp"] + "'\n",
  );
  execFileSync("pnpm", ["install", "--ignore-scripts"], {
    cwd,
    stdio: "inherit",
  });
  const options = {
    cwd,
    encoding: "utf8",
    env: { ...process.env, CODEX_HOME: cwd },
  };
  const cli = join(cwd, "node_modules/.bin/traceora");
  execFileSync(
    cli,
    ["mcp", "setup", "--demo", "--client", "codex", "--apply"],
    options,
  );
  assert.ok(readFileSync(join(cwd, "config.toml"), "utf8").includes(cwd));
  assert.match(
    execFileSync(
      cli,
      ["mcp", "doctor", "--demo", "--client", "codex"],
      options,
    ),
    /Verified 8/,
  );
  console.log("Packed CLI and MCP demo passed");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
