import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToString } from "react-dom/server";
import { parseDiagnosticReport } from "@traceora/core";

const require = createRequire(import.meta.url);
const contract = JSON.parse(readFileSync("runtime.json", "utf8"));
for (const [name, exports] of Object.entries(contract)) {
  for (const [mode, pkg] of [
    ["ESM", await import(name)],
    ["CommonJS", require(name)],
  ]) {
    for (const [key, type] of Object.entries(exports))
      assert.equal(typeof pkg[key], type, mode + " " + name + "." + key);
    if (name === "@traceora/react" || name === "@traceora/next/client") {
      const provider = pkg.TraceoraProvider ?? pkg.TraceoraNextProvider;
      const element = React.createElement(
        provider,
        { config: { enabled: true, devtools: true } },
        React.createElement("div", null, "Hello"),
      );
      assert.equal(renderToString(element), "<div>Hello</div>");
    }
  }
}
const report = JSON.parse(readFileSync("checkout.json", "utf8"));
assert.deepEqual(parseDiagnosticReport(JSON.stringify(report)), report);
console.log(
  "0.5.2 consumer passed: TypeScript, ESM, CommonJS, SSR and report v1",
);
