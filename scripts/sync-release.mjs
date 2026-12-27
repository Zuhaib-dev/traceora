import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const { version } = read("package.json");
const packages = readdirSync("packages", { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => read("packages/" + entry.name + "/package.json"))
  .filter((pkg) => !pkg.private);

if (!packages.length || packages.some((pkg) => pkg.version !== version))
  throw new Error("Check the workspace and package versions before syncing.");

const results = await Promise.all(
  packages.map(async ({ name }) => {
    const response = await fetch(
      "https://registry.npmjs.org/" + encodeURIComponent(name) + "/latest",
      { signal: AbortSignal.timeout(15000) },
    );
    if (!response.ok)
      throw new Error(name + " registry response " + response.status);
    const latest = await response.json();
    if (latest.name !== name || latest.version !== version)
      return name + " is at " + latest.version;
  }),
);
const pending = results.filter(Boolean);
if (pending.length) {
  console.error("Docs unchanged. Waiting for npm v" + version, ...pending);
  process.exitCode = 1;
} else {
  writeFileSync(
    "apps/web/app/docs/published.json",
    '{ "version": "' + version + '" }\n',
  );
  console.log(
    "Verified npm v" + version + " for all " + packages.length + " packages.",
  );
}
