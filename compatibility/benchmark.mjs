// Keep this workload comparable with the Phase 0 baseline. No timing assertions.
import { cpus } from "node:os";
import { performance } from "node:perf_hooks";
import {
  EventEmitter,
  EventStore,
  analyzeTracePerformance,
  createDiagnosticReport,
} from "../packages/core/dist/index.mjs";

function run(capacity) {
  const emitter = new EventEmitter(new EventStore(capacity));
  const root = emitter.startTrace("checkout");
  const event = {
    type: "NETWORK_RESPONSE",
    source: "window.fetch",
    metadata: {
      method: "GET",
      url: "/api/items",
      status: 200,
      durationMs: 120,
    },
  };
  const start = performance.now();
  for (let i = 0; i < 2 * capacity; i++) root.emit(event);
  const inserted = performance.now();
  const events = emitter.getAll();
  analyzeTracePerformance(events);
  const analyzed = performance.now();
  createDiagnosticReport(events);
  const reported = performance.now();
  for (let i = 0; i < 100; i++) emitter.getInteractionId(root.traceId);
  return {
    insertMs: inserted - start,
    snapshotAndAnalyzeMs: analyzed - inserted,
    reportMs: reported - analyzed,
    lookup100Ms: performance.now() - reported,
  };
}

console.log(
  process.version,
  cpus()[0]?.model,
  "medians of 11 runs after warmup",
);
for (const capacity of [1000, 10000]) {
  run(capacity);
  const runs = Array.from({ length: 11 }, () => run(capacity));
  const result = { capacity };
  for (const key of Object.keys(runs[0])) {
    const median = runs.map((row) => row[key]).sort((a, b) => a - b)[5];
    result[key] = Number(median.toFixed(3));
  }
  console.log(result);
}
