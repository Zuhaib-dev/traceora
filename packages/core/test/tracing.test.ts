import { describe, expect, it } from "vitest";
import {
  buildTraceSnapshot,
  isStructuredTraceEvent,
  isTraceDescriptor,
  isTraceFinding,
  isTraceProducer,
  type StructuredTraceEvent,
  type TraceDescriptor,
  type TraceProducer,
  type TraceFinding,
  type SpanObservation,
  type SpanLink,
  type TraceOutcome,
} from "../src";

const scope = { projectId: "checkout", sessionId: "session", generation: 1 };
const producer: TraceProducer = {
  ...scope,
  producerId: "browser",
  instanceId: "tab",
  runtime: "browser",
  runtimeVersion: "0.5.2",
  startedAt: 0,
  capabilities: ["fetch", "xhr"],
};
const trace: TraceDescriptor = {
  ...scope,
  traceId: "trace_1",
  rootKind: "interaction",
};
const finding: TraceFinding = {
  ...scope,
  traceId: trace.traceId,
  ruleId: "slow-query",
  ruleVersion: 1,
  severity: "warning",
  confidence: "confirmed",
  evidenceIds: ["e1"],
  remediation: "Inspect the query",
  occurrences: 1,
  firstObservedAt: 1,
  lastObservedAt: 2,
};

function point(
  sequence: number,
  operation?: SpanObservation,
): StructuredTraceEvent {
  return {
    ...scope,
    id: "e" + sequence,
    traceId: trace.traceId,
    sequence,
    producerId: producer.producerId,
    schemaVersion: 1,
    type:
      operation?.phase === "start"
        ? "NETWORK_REQUEST"
        : operation?.phase === "finish"
          ? "NETWORK_RESPONSE"
          : "STATE_CHANGE",
    timestamp: 1000 + sequence,
    monotonicMs: sequence * 5,
    operation,
  };
}
function start(n: number, spanId = "a", link?: SpanLink) {
  return point(n, {
    phase: "start",
    spanId,
    kind: "request",
    label: "GET /users",
    link,
  });
}
function end(n: number, spanId = "a", outcome: TraceOutcome = "success") {
  return point(n, { phase: "finish", spanId, outcome });
}
function complete(
  n: number,
  spanId = "db",
  link?: SpanLink,
): StructuredTraceEvent {
  return {
    ...point(n, {
      phase: "complete",
      spanId,
      kind: "database",
      label: "find",
      outcome: "success",
      link,
    }),
    type: "DATABASE_QUERY",
    duration: 2,
  };
}
const confirmed: SpanLink = {
  confidence: "confirmed",
  spanId: "a",
  evidenceIds: ["e1"],
  reason: "request context",
};

describe("structured record validation", () => {
  it("checks producer, trace and finding contracts", () => {
    expect(isTraceProducer(producer)).toBe(true);
    expect(isTraceDescriptor(trace)).toBe(true);
    expect(isTraceFinding(finding)).toBe(true);
    for (const patch of [
      { instanceId: "" },
      { runtime: "ios" },
      { runtimeVersion: " " },
      { capabilities: ["x", "x"] },
      { startedAt: Infinity },
    ])
      expect(isTraceProducer({ ...producer, ...patch })).toBe(false);
    for (const patch of [
      { rootKind: "invalid" },
      { outcome: "running" },
      { gaps: ["bogus"] },
      { generation: -1 },
      { sessionId: "a/b" },
    ])
      expect(isTraceDescriptor({ ...trace, ...patch })).toBe(false);
    for (const patch of [
      { lastObservedAt: 0 },
      { ruleVersion: 0 },
      { confidence: "guess" },
      { severity: "invalid" },
      { occurrences: 1.5 },
      { evidenceIds: [] },
      { remediation: "" },
    ])
      expect(isTraceFinding({ ...finding, ...patch })).toBe(false);
  });
  it.each([null, [], {}, false, "event"])(
    "rejects invalid record shapes %j",
    (v) => {
      for (const guard of [
        isTraceDescriptor,
        isTraceProducer,
        isStructuredTraceEvent,
        isTraceFinding,
      ])
        expect(guard(v)).toBe(false);
    },
  );
  it("checks scoped identity, time, schema and sequence", () => {
    expect(isStructuredTraceEvent(point(0))).toBe(true);
    for (const patch of [
      { schemaVersion: 2 },
      { schemaVersion: undefined },
      { traceId: "" },
      { id: "x".repeat(129) },
      { producerId: "" },
      { projectId: 0 },
      { sequence: -1 },
      { sequence: 1.2 },
      { sequence: 2 ** 53 },
      { timestamp: NaN },
      { monotonicMs: -1 },
      { duration: Infinity },
      { parentId: "e1" },
      { metadata: [] },
    ])
      expect(isStructuredTraceEvent({ ...point(1), ...patch })).toBe(false);
  });
  it("checks phase-specific fields and causal evidence", () => {
    for (const patch of [
      { spanId: "" },
      { phase: "pending" },
      { label: " " },
      { kind: "bogus" },
      { outcome: "success" },
      { link: confirmed },
      { link: { ...confirmed, spanId: "b", evidenceIds: [] } },
      { link: { ...confirmed, confidence: "unknown", spanId: "b" } },
    ])
      expect(
        isStructuredTraceEvent({
          ...start(1),
          operation: { ...start(1).operation, ...patch },
        }),
      ).toBe(false);
    expect(isStructuredTraceEvent({ ...start(1), duration: 1 })).toBe(false);
    expect(
      isStructuredTraceEvent({
        ...end(2),
        operation: { ...end(2).operation, label: "oops" },
      }),
    ).toBe(false);
    expect(
      isStructuredTraceEvent({
        ...complete(2),
        operation: { ...complete(2).operation, outcome: undefined },
      }),
    ).toBe(false);
  });
});

describe("trace reconstruction", () => {
  it("pairs parallel requests and retries by span even for identical labels and reverse delivery", () => {
    const records = [
      start(1),
      start(2, "b"),
      end(3, "b", "failure"),
      end(4),
      start(5, "retry"),
      end(6, "retry", "cancelled"),
    ];
    const snapshot = buildTraceSnapshot(
      { ...trace, outcome: "success" },
      [...records].reverse(),
    );
    expect(snapshot.outcome).toBe("success");
    expect(snapshot.gaps).toEqual([]);
    expect(
      snapshot.operations.map((op) => [
        op.spanId,
        op.status,
        op.eventIds,
        op.durationMs,
      ]),
    ).toEqual([
      ["a", "success", ["e1", "e4"], 15],
      ["b", "failure", ["e2", "e3"], 5],
      ["retry", "cancelled", ["e5", "e6"], 5],
    ]);
    expect(snapshot.firstObservedAt).toBe(1001);
    expect(snapshot.lastObservedAt).toBe(1006);
    expect(buildTraceSnapshot(trace, records).outcome).toBe("unknown");
  });
  it("keeps event ancestry separate from confirmed span ancestry across clocks", () => {
    const db = {
      ...complete(3, "db", confirmed),
      sequence: 1,
      producerId: "server",
      parentId: "e2",
      timestamp: 20,
    };
    const result = buildTraceSnapshot(trace, [
      start(1),
      point(2),
      db,
      { ...end(4), timestamp: 500 },
    ]);
    expect(result.events[0].parentId).toBe("e2");
    expect(result.operations[0]).toMatchObject({
      parentSpanId: "a",
      startedAt: 18,
      durationMs: 2,
      producerId: "server",
    });
    expect(result.operations[1].durationMs).toBe(15);
    expect(result.gaps).toEqual([]);
  });
  it("never derives elapsed time from wall clocks", () => {
    const bare = { ...end(2), monotonicMs: undefined };
    expect(
      buildTraceSnapshot(trace, [start(1), bare]).operations[0].durationMs,
    ).toBeUndefined();
    expect(
      buildTraceSnapshot(trace, [start(1), { ...bare, duration: 2.4 }])
        .operations[0].durationMs,
    ).toBe(2.4);
  });
  it("keeps inferred and unknown links advisory and allows inference to be hidden", () => {
    const inferred: SpanLink = { ...confirmed, confidence: "inferred" };
    const records = [
      start(1),
      complete(2, "db", inferred),
      complete(3, "other", {
        confidence: "unknown",
        reason: "no context",
        evidenceIds: [],
      }),
      end(4),
    ];
    const snapshot = buildTraceSnapshot(trace, records);
    expect(
      snapshot.operations.every((op) => op.parentSpanId === undefined),
    ).toBe(true);
    expect(snapshot.operations[1].link).toEqual(inferred);
    const hidden = buildTraceSnapshot(trace, records, {
      includeInferred: false,
    });
    expect(hidden.operations[1].link).toBeUndefined();
    expect(hidden.events[1].operation).not.toHaveProperty("link");
    expect(hidden.operations[2].link?.confidence).toBe("unknown");
    expect(
      buildTraceSnapshot(trace, [start(1), complete(2, "db", confirmed)], {
        includeInferred: false,
      }).operations[1].parentSpanId,
    ).toBe("a");
  });
  it("shows missing parents, eviction and truncated or disconnected producers", () => {
    const orphan = { ...complete(2, "db", confirmed), parentId: "missing" };
    const snapshot = buildTraceSnapshot(
      { ...trace, gaps: ["evicted", "truncated", "disconnected"] },
      [orphan, end(3)],
    );
    expect(snapshot.gaps).toEqual([
      "disconnected",
      "evicted",
      "missing-evidence",
      "missing-parent",
      "missing-start",
      "truncated",
    ]);
    expect(snapshot.operations).toHaveLength(1);
    expect(snapshot.events).toHaveLength(2);
    expect(
      buildTraceSnapshot(trace, [complete(2, "db", confirmed)]).gaps,
    ).toContain("missing-parent");
    expect(
      buildTraceSnapshot(trace, [{ ...point(1), parentId: "missing" }]).gaps,
    ).toContain("missing-parent");
  });
  it("expires an open operation only on its own clock and reconciles late evidence", () => {
    const clocks = new Map([
      ["browser", 14],
      ["server", 99999],
    ]);
    const live = buildTraceSnapshot(trace, [start(1)], { clocks, idleMs: 10 });
    expect(live.operations[0].status).toBe("running");
    expect(live.gaps).toEqual([]);
    clocks.set("browser", 15);
    const stale = buildTraceSnapshot(trace, [start(1)], { clocks, idleMs: 10 });
    expect(stale.operations[0].status).toBe("incomplete");
    expect(stale.gaps).toEqual(["missing-finish"]);
    const late = buildTraceSnapshot(trace, [...stale.events, end(2), end(2)]);
    expect(late.gaps).toEqual([]);
    expect(late.operations[0].status).toBe("success");
    expect(stale.events).toHaveLength(1);
    expect(buildTraceSnapshot(trace, [start(1)]).gaps).toEqual([
      "missing-finish",
    ]);
    expect(buildTraceSnapshot(trace, [end(2)]).gaps).toEqual(["missing-start"]);
  });
  it("copies and sanitizes labels and metadata and ignores unrelated input properties", () => {
    const record = {
      ...point(1),
      source: "Bearer secret",
      metadata: { token: "secret", nested: { a: 1 } },
      extra: "secret",
    };
    const db = complete(2);
    const injected = {
      ...db,
      operation: {
        ...db.operation!,
        label: "token=secret",
        parentSpanId: "fake",
      },
    };
    const snapshot = buildTraceSnapshot(trace, [record, injected]);
    expect(JSON.stringify(snapshot)).not.toContain("secret");
    expect(snapshot.operations[0].parentSpanId).toBeUndefined();
    record.metadata.nested.a = 2;
    expect(snapshot.events[0].metadata?.nested).toEqual({ a: 1 });
    expect(record.source).toBe("Bearer secret");
  });
  it("uses producer and sequence for stable ties and accepts exact redelivery", () => {
    const a = point(1),
      b = { ...point(2), timestamp: a.timestamp };
    expect(
      buildTraceSnapshot(trace, [b, a, { ...b }]).events.map((e) => e.id),
    ).toEqual(["e1", "e2"]);
  });
  it("deduplicates redelivery after metadata keys are reordered", () => {
    const a = { ...point(1), metadata: { nested: { status: 200, ok: true } } };
    const b = { ...point(1), metadata: { nested: { ok: true, status: 200 } } };
    expect(buildTraceSnapshot(trace, [a, b]).events).toHaveLength(1);
    expect(() =>
      buildTraceSnapshot(trace, [
        a,
        { ...b, metadata: { nested: { ok: false, status: 200 } } },
      ]),
    ).toThrow(/Conflicting/);
  });
  it("tracks missing link evidence independently of a known span", () => {
    const link = { ...confirmed, evidenceIds: ["e4"] };
    const batch = [start(1), complete(2, "db", link), end(3)];
    expect(buildTraceSnapshot(trace, batch).gaps).toEqual(["missing-evidence"]);
    expect(buildTraceSnapshot(trace, [...batch, point(4)]).gaps).toEqual([]);
  });
  it("rejects scope mixing, ambiguous identities and malformed lifecycles", () => {
    for (const patch of [
      { projectId: "other" },
      { generation: 2 },
      { sessionId: "other" },
      { traceId: "other" },
    ])
      expect(() =>
        buildTraceSnapshot(trace, [{ ...point(1), ...patch }]),
      ).toThrow(/scope/);
    for (const rows of [
      [],
      [point(1), { ...point(1), source: "different" }],
      [point(1), { ...point(2), sequence: 1 }],
      [start(1), start(2)],
      [end(1), end(2)],
      [end(1), start(2)],
      [complete(1), end(2, "db")],
      [end(1, "db"), complete(2)],
      [start(1), { ...end(2), producerId: "server" }],
      [start(1), { ...end(2), monotonicMs: 2 }],
      [
        { ...point(1), parentId: "e2" },
        { ...point(2), parentId: "e1" },
      ],
      [
        complete(1, "a", { ...confirmed, spanId: "b" }),
        complete(2, "b", confirmed),
      ],
    ])
      expect(() => buildTraceSnapshot(trace, rows)).toThrow();
    expect(() => buildTraceSnapshot(trace, [point(1)], { idleMs: 0 })).toThrow(
      /idle/,
    );
    expect(() =>
      buildTraceSnapshot(trace, [start(1)], {
        clocks: new Map([["browser", 1]]),
      }),
    ).toThrow(/clock/);
  });
});
