import assert from "node:assert/strict";
import {
  EventStore,
  EventEmitter,
  analyzeInsights,
} from "../packages/core/dist/index.mjs";
const store = new EventStore(10000);
const emitter = new EventEmitter(store);
const samples = [];
function fill(round) {
  for (let i = 0; i < 3000; i++) {
    const traceId = "t" + round + "-" + i;
    const emit = (type, n, metadata, parentId) =>
      emitter.record({
        traceId,
        type,
        timestamp: i * 10 + n,
        id: traceId + "-" + n,
        parentId,
        metadata,
      });
    emit("USER_INTERACTION", 0);
    emit("NETWORK_REQUEST", 1, { method: "GET" }, traceId + "-0");
    emit("NETWORK_RESPONSE", 2, { status: i % 8 ? 200 : 500 }, traceId + "-1");
    emit("COMPONENT_RENDER", 3, { durationMs: 3 }, traceId + "-0");
  }
  assert.equal(store.size, 10000);
  assert.equal(store.dropped, 2000);
  assert.ok(
    analyzeInsights(store.getAll()).some((f) => f.ruleId === "failed-request"),
  );
  assert.equal(store.getTrace("t" + round + "-2999").length, 4);
  store.clear();
  assert.equal(store.size, 0);
  assert.deepEqual(store.getTrace("t" + round + "-2999"), []);
  assert.equal(store.getInteractionId("t" + round + "-2999"), undefined);
  assert.equal(store.getById("t" + round + "-2999-0"), undefined);
}
for (let i = 0; i < 12; i++) {
  fill(i);
  global.gc();
  samples.push(process.memoryUsage().heapUsed);
}
const growth = samples.at(-1) - samples[2];
console.log(
  "Mixed events, 12 fill/clear cycles, retained bytes after warmup",
  growth,
);
assert.ok(growth < 8 * 1024 * 1024, "More than 8 MiB retained after warmup");
