import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { realpathSync } from "node:fs";
import { join, sep } from "node:path";
import { once } from "node:events";
import React from "react";
import { renderToString } from "react-dom/server";
import { TraceoraProvider } from "@traceora/react";
import {
  EventEmitter,
  EventStore,
  createDiagnosticReport,
  parseDiagnosticReport,
} from "@traceora/core";
import express from "express";
import { traceora, emitTraceEvent } from "@traceora/express";
import { TraceoraNextProvider } from "@traceora/next/client";
import { withTraceora, emitTraceEvent as nextEvent } from "@traceora/next";
const require = createRequire(import.meta.url);
for (const name of process.argv.slice(2)) {
  assert(
    realpathSync(require.resolve(name)).startsWith(
      join(process.cwd(), "node_modules") + sep,
    ),
  );
  await import(name);
  require(name);
}
for (const dep of ["mongoose", "@prisma/client"])
  assert.throws(() =>
    createRequire(require.resolve("@traceora/node")).resolve(dep),
  );
const emitter = new EventEmitter(new EventStore());
emitter
  .startTrace("checkout")
  .emit({
    type: "STATE_CHANGE",
    metadata: {
      adapter: "tanstack",
      stage: "rollback",
      nextState: { key: "private" },
    },
  });
const report = parseDiagnosticReport(
  JSON.stringify(createDiagnosticReport(emitter.getAll())),
);
assert.equal(report.events[1].metadata.stage, "rollback");
assert.ok(!JSON.stringify(report).includes("private"));
for (const provider of [TraceoraProvider, TraceoraNextProvider])
  assert.equal(
    renderToString(React.createElement(provider, null, "ready")),
    "ready",
  );

const app = express();
app.use(traceora({ enabled: true }));
app.get("/", async (req, res) => {
  await new Promise((resolve) => setTimeout(resolve, Number(req.query.wait)));
  emitTraceEvent({ type: "DATABASE_QUERY", source: "before" });
  res.write("first");
  emitTraceEvent({ type: "DATABASE_QUERY", source: "after" });
  res.end("second");
});
const server = app.listen(0, "127.0.0.1");
try {
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/";
  await Promise.all(
    [45, 1, 10].map(async (wait) => {
      const traceId = "test-" + wait;
      const headers = {
        "X-Traceora-TraceId": traceId,
        "X-Traceora-RequestId": "request-" + wait,
      };
      const res = await fetch(url + "?wait=" + wait, { headers });
      assert.equal(await res.text(), "firstsecond");
      const events = JSON.parse(res.headers.get("x-traceora-events"));
      assert.equal(events.length, 1);
      assert.equal(events[0].source, "before");
      assert.equal(events[0].traceId, traceId);
      assert.equal(
        res.headers.get("x-traceora-requestid"),
        headers["X-Traceora-RequestId"],
      );
      const route = withTraceora(
        async () => {
          nextEvent({ type: "DATABASE_QUERY", source: "route" });
          return new Response("ok");
        },
        { enabled: true },
      );
      const result = await route(new Request(url, { headers }));
      assert.equal(
        JSON.parse(result.headers.get("x-traceora-events"))[0].traceId,
        traceId,
      );
    }),
  );
} finally {
  server.close();
  server.closeAllConnections();
}
console.log(
  "Clean offline install passed",
  Object.fromEntries(
    ["react", "vite", "express", "next"].map((name) => [
      name,
      require(name + "/package.json").version,
    ]),
  ),
);
