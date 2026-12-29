import { writeFileSync } from "node:fs";
import { releasePackages } from "./release-packages.mjs";

const { version, all: packages } = releasePackages();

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
