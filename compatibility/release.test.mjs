import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { releasePackages } from "../scripts/release-packages.mjs";

test("archive checks and docs sync share the same public release set", (t) => {
  const root = mkdtempSync(join(tmpdir(), "traceora-release-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (dir, manifest) => {
    mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, dir, "package.json"), JSON.stringify(manifest));
  };
  write(".", { version: "1.0.0" });
  write("packages/internal", { private: true, version: "0.0.0" });
  assert.throws(() => releasePackages(root), /No public/);
  const pkg = { name: "@traceora/core", version: "1.0.0" };
  write("packages/core", pkg);
  assert.deepEqual(releasePackages(root).packages, [
    { directory: "core", ...pkg },
  ]);
  write("packages/core", { ...pkg, version: "0.5.2" });
  assert.throws(() => releasePackages(root), /packages\/core/);
  write("packages/core", { ...pkg, name: "@traceora/other" });
  assert.throws(() => releasePackages(root), /packages\/core/);
});
