import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  symlinkSync,
  rmSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const apps = [
  [
    "react",
    "src/main.tsx",
    '"use client";\r\nimport {createRoot} from "react-dom/client";\r\ncreateRoot(document.body).render(<App />);\r\n',
    "examples/react-vite",
    "@traceora/react",
  ],
  [
    "express",
    "src/index.ts",
    'import express from "express";\nconst app=express();\napp.listen(4111);\n',
    "examples/express-server",
    "@traceora/express",
  ],
  [
    "next",
    "app/layout.tsx",
    'import React from "react";\nexport default function Layout({children}){return <html><body>{children}</body></html>}\n',
    "apps/web",
    "@traceora/next",
  ],
];
function fixture(t, [kind, file, source, example, pkg], missing = false) {
  const root = mkdtempSync(join(tmpdir(), "traceora-setup-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const entry = join(root, file);
  mkdirSync(dirname(entry), { recursive: true });
  writeFileSync(entry, source);
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      dependencies: {
        [kind]: "*",
        ...(missing ? {} : { [pkg]: "workspace:*" }),
      },
    }),
  );
  symlinkSync(
    resolve(example, "node_modules"),
    join(root, "node_modules"),
    "dir",
  );
  function run(command, apply = false, code = 0, ...args) {
    const result = spawnSync(
      process.execPath,
      [
        "scripts/traceora.mjs",
        command,
        root,
        ...args,
        ...(apply ? ["--apply"] : []),
      ],
      { encoding: "utf8" },
    );
    assert.equal(result.status, code, result.stderr + result.stdout);
    return result.stdout + result.stderr;
  }
  return { entry, root, run, read: () => readFileSync(entry, "utf8") };
}
test("mixed dependencies require an explicit declared framework", (t) => {
  const { root, run, read } = fixture(t, apps[0]);
  const path = join(root, "package.json");
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  manifest.dependencies.express = "*";
  writeFileSync(path, JSON.stringify(manifest));
  const original = read();
  assert.match(run("init", true, 1), /--framework/);
  assert.match(run("init", true, 1, "--framework", "next"), /--framework/);
  assert.equal(read(), original);
  run("init", true, 0, "--framework", "react");
  assert.match(read(), /TraceoraProvider/);
  run("rollback", true, 0, "--framework", "react");
  assert.equal(read(), original);
});
for (const app of apps)
  test(
    app[0] +
      " preview, apply, doctor, idempotence, removal and rollback preserve edits",
    (t) => {
      const { root, entry, read, run } = fixture(t, app);
      const original = read();
      assert.match(run("setup"), /Preview only/);
      assert.equal(read(), original);
      assert.match(run("status"), /absent/);
      run("doctor", false, 1);
      run("setup", true);
      const applied = read();
      assert.match(applied, /traceora:setup:v1/);
      if (app[0] === "react")
        assert.ok(applied.startsWith('"use client";\r\n'));
      assert.match(run("doctor"), /Static checks passed/);
      assert.match(run("setup", true), /No changes/);
      assert.equal(read(), applied);
      run("remove");
      assert.equal(read(), applied);
      run("remove", true);
      assert.equal(read(), original);
      run("setup", true);
      writeFileSync(entry, read() + "// later edit");
      run("rollback", true);
      assert.equal(read(), original + "// later edit");
      assert.deepEqual(readdirSync(dirname(entry)), [app[1].split("/").at(-1)]);
      assert.ok(!readdirSync(root).includes(".vscode"));
    },
  );
test("refuses missing packages, multiple entries and changed managed code", (t) => {
  const missing = fixture(t, apps[0], true);
  assert.match(missing.run("setup", true, 1), /Missing Traceora/);
  assert.equal(missing.read(), apps[0][2]);
  const { root, entry, run, read } = fixture(t, apps[0]);
  run("setup", true);
  const edited = read().replace("autoTrace: true", "autoTrace: false");
  writeFileSync(entry, edited);
  assert.match(run("rollback", true, 1), /changed/);
  assert.equal(read(), edited);
  writeFileSync(join(root, "src/index.tsx"), "");
  assert.match(run("setup", true, 1), /Expected one conventional/);
});
test("leaves manual providers intact and rejects symlinked and malformed entries", (t) => {
  const { entry, root, run, read } = fixture(t, apps[0]);
  const manual =
    'import {TraceoraProvider as Existing} from "@traceora/react";\n' +
    read().replace("<App />", "<Existing><App /></Existing>");
  writeFileSync(entry, manual);
  assert.match(run("setup", true), /left untouched/);
  assert.equal(read(), manual);
  writeFileSync(entry, "<broken");
  run("setup", true, 1);
  rmSync(entry);
  symlinkSync(join(root, "package.json"), entry);
  assert.match(run("setup", true, 1), /linked/);
});
