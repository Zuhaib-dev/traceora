import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path) => JSON.parse(readFileSync(path, "utf8"));

// Building an internal workspace does not make it a release candidate.
export function releasePackages(root = process.cwd()) {
  const { version } = read(join(root, "package.json"));
  const folder = join(root, "packages");
  const packages = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name: directory }) => ({
      ...read(join(folder, directory, "package.json")),
      directory,
    }))
    .filter((pkg) => !pkg.private);
  if (!packages.length) throw new Error("No public packages found");
  for (const pkg of packages) {
    if (pkg.name !== "@traceora/" + pkg.directory || pkg.version !== version)
      throw new Error(
        "Check release name and version in packages/" + pkg.directory,
      );
  }
  const tools = existsSync(join(root, "tools"))
    ? ["mcp", "cli"].map((directory) => {
        const pkg = read(join(root, "tools", directory, "package.json"));
        if (
          pkg.private ||
          pkg.version !== version ||
          pkg.name !== "@traceora/" + directory
        )
          throw Error("Check release name and version in tools/" + directory);
        return { ...pkg, directory };
      })
    : [];
  return { version, packages, tools, all: [...packages, ...tools] };
}
