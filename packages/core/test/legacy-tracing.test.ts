import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import {
  readLegacyTraces,
  projectTraceEvent,
  parseDiagnosticReport,
  EventEmitter,
  EventStore,
  type TraceProducer,
  type TraceEvent,
} from "../src";

const producer: TraceProducer = {
  projectId: "shop",
  sessionId: "history",
  generation: 0,
  producerId: "legacy",
  instanceId: "archive",
  runtime: "legacy",
  runtimeVersion: "0.5.2",
  startedAt: 0,
  capabilities: [],
};
const fixture = new URL(
  "../../../compatibility/0.5.2/checkout.json",
  import.meta.url,
);
function event(
  id: string,
  type: TraceEvent["type"],
  parentId?: string,
  metadata?: TraceEvent["metadata"],
): TraceEvent {
  return { id, type, timestamp: 120, traceId: "checkout", parentId, metadata };
}

describe("legacy trace reader", () => {
  it("reads the frozen checkout report without mutating the 0.5.2 event graph", () => {
    const report = parseDiagnosticReport(readFileSync(fixture, "utf8"));
    const before = JSON.stringify(report);
    const [trace] = readLegacyTraces(report.events, producer);
    expect(JSON.stringify(report)).toEqual(before);
    expect(trace).toMatchObject({
      rootKind: "interaction",
      traceId: "trace_012345abcdef",
      outcome: "unknown",
      gaps: [],
    });
    expect(trace.events.map((e) => e.parentId)).toEqual(
      report.events.map((e) => e.parentId),
    );
    expect(trace.operations).toMatchObject([
      {
        kind: "request",
        status: "failure",
        durationMs: 33,
        eventIds: ["evt_2", "evt_4"],
      },
      {
        kind: "database",
        parentSpanId: "evt_2",
        durationMs: 15,
        startedAt: 1700000000014,
      },
    ]);
  });
  it("handles simultaneous requests, failures and explicit cancellation", () => {
    const [trace] = readLegacyTraces(
      [
        event("q1", "NETWORK_REQUEST"),
        event("q2", "NETWORK_REQUEST"),
        event("q3", "NETWORK_REQUEST"),
        event("a3", "NETWORK_ERROR", "q3", { name: "AbortError" }),
        event("a2", "NETWORK_ERROR", "q2", { error: "Network Error" }),
        event("a1", "NETWORK_RESPONSE", "q1", { status: 204 }),
      ],
      producer,
    );
    expect(trace.operations.map((op) => [op.eventIds, op.status])).toEqual([
      [["q1", "a1"], "success"],
      [["q2", "a2"], "failure"],
      [["q3", "a3"], "cancelled"],
    ]);
  });
  it("never matches a response by proximity or across traces", () => {
    const snapshots = readLegacyTraces(
      [
        event("a", "NETWORK_REQUEST"),
        event("b", "NETWORK_RESPONSE"),
        { ...event("c", "NETWORK_ERROR", "a"), traceId: "other" },
      ],
      producer,
    );
    expect(snapshots[0].gaps).toEqual(
      expect.arrayContaining(["missing-finish", "missing-start"]),
    );
    expect(snapshots[0].operations[0].status).toBe("incomplete");
    expect(snapshots[1].gaps).toEqual(
      ["missing-start", "missing-parent"].sort(),
    );
    expect(snapshots[1].operations).toHaveLength(0);
  });
  it("keeps a header-only server response separate from the outer fetch", () => {
    const [snapshot] = readLegacyTraces(
      [
        event("request", "NETWORK_REQUEST"),
        event("upstream", "NETWORK_RESPONSE", "request", {
          server: true,
          status: 502,
        }),
        event("outer", "NETWORK_RESPONSE", "request", { status: 200 }),
      ],
      producer,
    );
    expect(snapshot.operations).toMatchObject([
      { status: "success", eventIds: ["request", "outer"] },
    ]);
    expect(snapshot.gaps).toContain("missing-start");
  });
  it("preserves partial history after store eviction", () => {
    const emitter = new EventEmitter(new EventStore(1));
    const handle = emitter.startTrace("Load");
    const request = handle.emit({ type: "NETWORK_REQUEST" });
    handle.emit({
      type: "NETWORK_RESPONSE",
      parentId: request.id,
      metadata: { ok: true },
    });
    const [trace] = readLegacyTraces(emitter.getAll(), producer);
    expect(trace.rootKind).toBe("unknown");
    expect(trace.events[0].parentId).toBe(request.id);
    expect(trace.gaps).toContain("missing-start");
  });
  it("keeps independent points separate and avoids trace ID collisions", () => {
    const records = [
      { ...event("a", "APP_START"), traceId: undefined },
      { ...event("b", "CONSOLE_WARNING"), traceId: undefined },
      { ...event("c", "STATE_CHANGE"), traceId: "a" },
    ];
    const snapshots = readLegacyTraces(records, producer);
    expect(snapshots).toHaveLength(3);
    expect(new Set(snapshots.map((t) => t.traceId)).size).toBe(3);
    expect(snapshots.every((t) => t.rootKind === "unknown")).toBe(true);
    expect(readLegacyTraces([], producer)).toEqual([]);
  });
  it("distinguishes the old standalone network root from explicit interactions", () => {
    const emitter = new EventEmitter(new EventStore());
    emitter.startTrace("GET /users", { url: "/users", method: "GET" });
    emitter.startTrace("Checkout", { method: "POST", url: "/orders" });
    const traces = readLegacyTraces(emitter.getAll(), producer);
    expect(traces.map((t) => t.rootKind)).toEqual([
      "background",
      "interaction",
    ]);
  });
  it("uses explicit render timings, handles server actions and redacts old metadata", () => {
    const [trace] = readLegacyTraces(
      [
        {
          ...event("r", "COMPONENT_RENDER", undefined, {
            durationMs: 3,
            token: "private",
          }),
          source: "Product",
        },
        {
          ...event("s", "SERVER_ACTION", undefined, { status: "error" }),
          duration: 12,
        },
        event("db", "DATABASE_QUERY", undefined, {
          status: { toString: "private" },
        }),
      ],
      producer,
    );
    expect(trace.operations).toMatchObject([
      { kind: "render", label: "Product", durationMs: 3 },
      { kind: "server", status: "failure", durationMs: 12 },
      { kind: "database", status: "unknown" },
    ]);
    expect(trace.events[0].metadata?.token).toBe("[REDACTED]");
  });
  it("rejects malformed or ambiguous legacy identity and versioned inputs", () => {
    const a = event("a", "APP_START");
    expect(() => readLegacyTraces([a, a], producer)).toThrow(/duplicate/);
    expect(() =>
      readLegacyTraces([{ ...a, timestamp: NaN }], producer),
    ).toThrow(/Invalid/);
    expect(() =>
      readLegacyTraces([a], { ...producer, runtime: "browser" }),
    ).toThrow(/legacy producer/);
    const structured = { ...a, schemaVersion: 2 };
    expect(() => readLegacyTraces([structured], producer)).toThrow(/Invalid/);
  });
});

it("keeps automatic root kinds after history and report filtering", () => {
  for (const destination of ["history", "report"] as const) {
    const project = (e: TraceEvent) => projectTraceEvent(e, destination);
    const poll = event("poll", "NETWORK_REQUEST", undefined, {
      background: true,
    });
    const click = {
      ...event("action", "USER_INTERACTION", undefined, { automatic: true }),
      source: "Click button",
      traceId: "action",
    };
    const [a, b] = readLegacyTraces([project(poll), project(click)], producer);
    expect(a.rootKind).toBe("background");
    expect(b.rootKind).toBe("interaction");
    expect(b.events[0].source).toBe("Click button");
  }
});
