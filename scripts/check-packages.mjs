import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { join } from "node:path";
import assert from "node:assert/strict";

const requireReact = createRequire(
  new URL("../packages/react/package.json", import.meta.url),
);
const react = requireReact("react");
const { renderToString } = requireReact("react-dom/server");
for (const pkg of [
  requireReact("./dist/index.js"),
  await import("../packages/react/dist/index.mjs"),
]) {
  const element = react.createElement(
    pkg.TraceoraProvider,
    { config: { enabled: true, devtools: true } },
    react.createElement("div", null, "Hello"),
  );
  assert.equal(renderToString(element), "<div>Hello</div>");
}

const dir = mkdtempSync(join(tmpdir(), "traceora-pack-"));
try {
  const names = readdirSync("packages", { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  const version = JSON.parse(readFileSync("package.json", "utf8")).version;
  execFileSync("pnpm", [
    "--filter",
    "./packages/**",
    "pack",
    "--pack-destination",
    dir,
  ]);
  for (const name of names) {
    const file = join(dir, "traceora-" + name + "-" + version + ".tgz");
    const manifest = JSON.parse(
      execFileSync("tar", ["-xOf", file, "package/package.json"], {
        encoding: "utf8",
      }),
    );
    const files = new Set(
      execFileSync("tar", ["-tf", file], { encoding: "utf8" })
        .trim()
        .split("\n"),
    );
    assert.equal(manifest.name, "@traceora/" + name);
    assert.equal(manifest.version, version);
    assert.equal(manifest.repository.directory, "packages/" + name);
    assert.equal(manifest.publishConfig.access, "public");
    assert.equal(new URL(manifest.homepage).pathname, "/docs/" + name);
    assert.equal(
      manifest.bugs.url,
      "https://github.com/zuhaib-dev/traceora/issues",
    );
    assert(
      !manifest.private && manifest.description && manifest.keywords.length,
    );
    assert(!JSON.stringify(manifest).includes("workspace:"));
    assert(files.has("package/LICENSE") && files.has("package/README.md"));
    const readme = execFileSync("tar", ["-xOf", file, "package/README.md"], {
      encoding: "utf8",
    });
    assert.equal(
      readme,
      readFileSync(join("packages", name, "README.md"), "utf8"),
    );
    assert(
      readme.includes(manifest.homepage) && readme.includes("v" + version),
    );
    for (const item of Object.values(manifest.exports)) {
      for (const path of Object.values(item))
        assert(files.has("package/" + path.slice(2)), path);
    }
    if (name === "react")
      assert([...files].some((path) => path.startsWith("package/dist/Panel-")));
    console.log(manifest.name, version, files.size, "files");
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
