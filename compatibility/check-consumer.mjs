import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// Only link third-party packages from the frozen installation. All Traceora
// imports must resolve to the packed files, even when run from a workspace.
function link(source, target) {
  mkdirSync(dirname(target), { recursive: true });
  symlinkSync(realpathSync(source), target, "junction");
}

export function checkConsumer(dir, packages) {
  const modules = join(dir, "node_modules");
  const publicNames = new Set(packages.map((pkg) => pkg.name));
  for (const { name, directory, version } of packages) {
    const target = join(modules, name);
    mkdirSync(target, { recursive: true });
    execFileSync("tar", [
      "-xzf",
      join(dir, "traceora-" + directory + "-" + version + ".tgz"),
      "--strip-components=1",
      "-C",
      target,
    ]);
    const manifest = JSON.parse(
      readFileSync(join(target, "package.json"), "utf8"),
    );
    for (const [dep, spec] of Object.entries(manifest.dependencies ?? {})) {
      if (dep.startsWith("@traceora/")) {
        assert(publicNames.has(dep), name + " depends on unpublished " + dep);
        assert.equal(spec, version, name + " must pin " + dep);
      } else {
        link(
          resolve("packages", directory, "node_modules", dep),
          join(target, "node_modules", dep),
        );
      }
    }
  }
  const peers = {
    "packages/react": [
      "react",
      "react-dom",
      "@types/react",
      "@types/react-dom",
    ],
    "packages/express": ["express", "@types/express"],
    "packages/vite-plugin": ["vite"],
    "packages/next": ["next"],
    ".": ["@types/node"],
  };
  for (const [folder, names] of Object.entries(peers))
    for (const name of names)
      link(resolve(folder, "node_modules", name), join(modules, name));

  cpSync(new URL("./0.5.2/", import.meta.url), dir, { recursive: true });
  const run = (...args) =>
    execFileSync(process.execPath, args, { cwd: dir, stdio: "inherit" });
  run(
    require.resolve("typescript/bin/tsc"),
    "--noEmit",
    "--strict",
    "--resolveJsonModule",
    "--esModuleInterop",
    "--module",
    "ESNext",
    "--moduleResolution",
    "Bundler",
    "--target",
    "ES2022",
    "--jsx",
    "react-jsx",
    "consumer.tsx",
  );
  run("consumer.mjs");
  run("--test", "transport.mjs");
}
