import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

export function installPacked(dir, packages) {
  const cwd = join(dir, "isolated");
  mkdirSync(cwd);
  const deps = Object.fromEntries(
    packages.map((p) => [
      p.name,
      "file:../traceora-" + p.directory + "-" + p.version + ".tgz",
    ]),
  );
  for (const [folder, names] of [
    ["examples/react-vite", ["react", "react-dom", "vite"]],
    ["packages/express", ["express"]],
    ["packages/next", ["next"]],
  ]) {
    for (const name of names)
      deps[name] = JSON.parse(
        readFileSync(
          resolve(folder, "node_modules", name, "package.json"),
          "utf8",
        ),
      ).version;
  }
  if (process.env.TRACEORA_PEERS === "floor")
    Object.assign(deps, {
      react: "18.3.1",
      "react-dom": "18.3.1",
      vite: "5",
      next: "13",
      express: "4",
    });
  if (process.env.TRACEORA_PEERS === "modern")
    Object.assign(deps, { express: "5" });
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({
      name: "traceora-consumer",
      private: true,
      type: "module",
      dependencies: deps,
    }),
  );
  writeFileSync(
    join(cwd, "pnpm-workspace.yaml"),
    "overrides:\n" +
      packages
        .map((p) => "  '" + p.name + "': '" + deps[p.name] + "'")
        .join("\n") +
      "\n",
  );
  // Resolve consumer ranges and warm the package cache before the network-free pass.
  execFileSync(
    "pnpm",
    [
      "install",
      "--ignore-scripts",
      "--modules-dir=.warmup",
      "--virtual-store-dir=.warmup/.pnpm",
    ],
    { cwd, stdio: "inherit" },
  );
  execFileSync(
    "pnpm",
    ["install", "--offline", "--ignore-scripts", "--frozen-lockfile"],
    { cwd, stdio: "inherit" },
  );
  copyFileSync(
    new URL("./isolated-consumer.mjs", import.meta.url),
    join(cwd, "verify.mjs"),
  );
  execFileSync(
    process.execPath,
    ["verify.mjs", ...packages.map((p) => p.name)],
    { cwd, stdio: "inherit" },
  );
}
