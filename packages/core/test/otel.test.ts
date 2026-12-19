import { describe, expect, it } from "vitest";
import { EventEmitter, EventStore } from "../src";
import {
  attachOpenTelemetryExporter,
  fromOpenTelemetrySpans,
  toOpenTelemetrySpans,
} from "../src/otel";
import { TraceEvent } from "../src/types";

describe("OpenTelemetry conversion", () => {
  it("converts Traceora events to stable spans and back", () => {
    const events: TraceEvent[] = [
      {
        id: "evt1",
        type: "NETWORK_ERROR",
        timestamp: 100,
        duration: 25,
        traceId: "abc",
        source: "fetch",
        metadata: { status: 500 },
      },
    ];
    const spans = toOpenTelemetrySpans(events);
    expect(spans[0]).toMatchObject({
      name: "NETWORK_ERROR fetch",
      startTimeUnixNano: "75000000",
      endTimeUnixNano: "100000000",
      status: { code: 2 },
    });
    expect(fromOpenTelemetrySpans(spans)[0]).toMatchObject({
      type: "NETWORK_ERROR",
      timestamp: 100,
      duration: 25,
      traceId: spans[0].traceId,
    });
  });
});

it("only follows explicit parents and reports HTTP failure", () => {
  const base = { id: "a", timestamp: 200, type: "NETWORK_REQUEST" as const };
  const spans = toOpenTelemetrySpans([
    base,
    { ...base, id: "b" },
    { ...base, id: "c", traceId: "foo" },
    { ...base, id: "d", traceId: "foo" },
    {
      ...base,
      id: "e",
      traceId: "foo",
      parentId: "c",
      metadata: { ok: false },
    },
  ]);
  expect(spans.slice(0, 4).every((span) => !span.parentSpanId)).toBe(true);
  expect(spans[4].parentSpanId).toBe(spans[2].spanId);
  expect(spans[4].status.code).toBe(2);
});
it("waits for in-flight batches when disposed", async () => {
  const emitter = new EventEmitter(new EventStore());
  let resolve!: () => void;
  const sink = attachOpenTelemetryExporter(
    emitter,
    () =>
      new Promise<void>((done) => {
        resolve = done;
      }),
    { batchSize: 1 },
  );
  emitter.emit({ type: "APP_START" });
  let finished = false;
  const done = sink.dispose().then(() => {
    finished = true;
  });
  await Promise.resolve();
  await Promise.resolve();
  expect(finished).toBe(false);
  resolve();
  await done;
  expect(finished).toBe(true);
});
