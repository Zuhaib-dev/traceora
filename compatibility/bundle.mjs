// Compare identical production entries, changing only the provider import/wrapper.
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
const root = resolve("examples/react-vite");
const require = createRequire(resolve(root, "package.json"));
const { build } = await import(require.resolve("vite"));
async function measure(instrumented) {
  const entry = resolve(root, "src/traceora-size.jsx");
  const app = 'React.createElement("button",null,"Checkout")';
  const code = `import React from "react";
 import {createRoot} from "react-dom/client";
 ${instrumented ? 'import {TraceoraProvider} from "@traceora/react";' : ""}
 createRoot(document.body).render(${instrumented ? "React.createElement(TraceoraProvider,null," + app + ")" : app});`;
  const { output } = await build({
    root,
    configFile: false,
    logLevel: "error",
    resolve: { dedupe: ["react", "react-dom"] },
    plugins: [
      {
        name: "size-fixture",
        resolveId(id) {
          if (id === entry) return id;
        },
        load(id) {
          if (id === entry) return code;
        },
      },
    ],
    build: { write: false, rollupOptions: { input: entry } },
  });
  const chunks = output.filter((c) => c.type === "chunk");
  const initial = new Set();
  function include(name) {
    if (initial.has(name)) return;
    const chunk = chunks.find((c) => c.fileName === name);
    assert.ok(chunk);
    initial.add(name);
    chunk.imports.forEach(include);
  }
  chunks.filter((c) => c.isEntry).forEach((c) => include(c.fileName));
  assert.ok(initial.size);
  let bytes = 0;
  for (const c of chunks) {
    if (!initial.has(c.fileName)) continue;
    assert.doesNotMatch(
      c.code,
      /Open Traceora DevTools|traceora_report_summary/,
    );
    bytes += gzipSync(c.code).length;
  }
  return bytes;
}
const bare = await measure(false),
  provider = await measure(true);
console.log("React production initial JS gzip bytes", {
  bare,
  provider,
  delta: provider - bare,
});
