import { installPacked } from "../compatibility/packed-install.mjs";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { releasePackages } from "./release-packages.mjs";
import { checkConsumer } from "../compatibility/check-consumer.mjs";
import { join, posix } from "node:path";
import ts from "typescript";
import assert from "node:assert/strict";

const { version, packages } = releasePackages();
const dir = mkdtempSync(join(tmpdir(), "traceora-pack-"));
try {
  execFileSync("pnpm", [
    ...packages.flatMap(({ name }) => ["--filter", name]),
    "pack",
    "--pack-destination",
    dir,
  ]);
  for (const { directory: name } of packages) {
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
    for (const field of ["main", "module", "types"])
      assert(
        files.has("package/" + manifest[field].replace(/^\.\//, "")),
        manifest[field],
      );
    // Dynamic imports are not exercised by SSR. Check both packed module graphs.
    for (const path of files) {
      if (!/\.[cm]?js$/.test(path)) continue;
      const source = execFileSync("tar", ["-xOf", file, path], {
        encoding: "utf8",
      });
      for (const { fileName } of ts.preProcessFile(source, true, true)
        .importedFiles) {
        if (!fileName.startsWith(".")) continue;
        assert(
          files.has(posix.join(posix.dirname(path), fileName)),
          manifest.name + " missing " + fileName + " imported from " + path,
        );
      }
    }
    console.log(manifest.name, version, files.size, "files");
  }
  checkConsumer(dir, packages);
  if (process.argv.includes("--install")) installPacked(dir, packages);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
