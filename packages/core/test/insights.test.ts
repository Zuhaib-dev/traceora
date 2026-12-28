import { it, expect, describe } from "vitest";
import {
  analyzeInsights,
  createDiagnosticReport,
  parseDiagnosticReport,
  projectTraceEvent,
  buildTraceSnapshot,
  isTraceFinding,
  insightRules,
  type TraceEvent,
  type StructuredTraceEvent,
} from "../src";

const row = (
  id: string,
  type: TraceEvent["type"],
  timestamp: number,
  metadata: TraceEvent["metadata"] = {},
  parentId?: string,
): TraceEvent => ({ id, type, timestamp, metadata, parentId, traceId: "t" });
const root = row("click", "USER_INTERACTION", 0);
const get = (id: string, t: number, key = "endpoint-1") =>
  row(
    id,
    "NETWORK_REQUEST",
    t,
    { method: "GET", endpointId: key, url: "/private/" + key },
    "click",
  );
const done = (id: string, t: number, status = 200) =>
  row("end-" + id, "NETWORK_RESPONSE", t, { status }, id);
const renders = Array.from({ length: 10 }, (_, i) =>
  row("r" + i, "COMPONENT_RENDER", i * 100, { instanceId: "react-1" }),
);
const query = (id: string, t: number) => ({
  ...row(id, "DATABASE_QUERY", t, { lookupId: "lookup-1", server: true }, "a"),
  duration: 2,
});
const seed = row(
  "seed",
  "DATABASE_QUERY",
  5,
  { listRead: true, rowCount: 3, server: true },
  "a",
);
const n1 = [
  root,
  get("a", 1),
  seed,
  query("b", 8),
  query("c", 12),
  query("d", 16),
];
const chain = [
  root,
  get("a", 1),
  done("a", 401),
  get("b", 402, "endpoint-2"),
  done("b", 802),
  get("c", 803, "endpoint-3"),
  done("c", 1203),
];
const ids = (events: TraceEvent[]) =>
  analyzeInsights(events).map((f) => f.ruleId);
describe("insight rules", () => {
  it("keeps only threshold hits, counts errors once and excludes cancellations, opaque responses and mocks", () => {
    const failed = { ...done("b", 2, 503), duration: 1000 };
    const events = [
      { ...done("a", 1), duration: 999 },
      failed,
      failed,
      { ...query("q", 4), duration: 500 },
      { ...query("z", 5), duration: 499 },
      row("error", "NETWORK_ERROR", 6),
      row("abort", "NETWORK_ERROR", 7, { aborted: true }),
      row("mock", "NETWORK_RESPONSE", 8, { mocked: true, status: 500 }),
      row("opaque", "NETWORK_RESPONSE", 9, { status: 0, ok: false }),
      row("warning", "PERFORMANCE_WARNING", 10, { status: 500 }),
    ];
    expect(ids(events)).toEqual([
      "failed-request",
      "slow-query",
      "failed-request",
      "slow-request",
    ]);
    expect(
      analyzeInsights(events, {
        slowQueryMs: 501,
        slowRequestMs: 1001,
        disabled: ["failed-request"],
      }),
    ).toEqual([]);
  });
  it("counts a rolling second by instance, excluding mounts, redelivery and elapsed hook timings", () => {
    expect(ids(renders.slice(1))).toEqual([]);
    expect(ids([...renders.slice(1), renders[1]])).toEqual([]);
    expect(
      ids([
        ...renders.slice(1),
        { ...renders[0], metadata: { instanceId: "react-2" } },
      ]),
    ).toEqual([]);
    expect(
      ids([
        ...renders.slice(1),
        { ...renders[0], metadata: { instanceId: "react-1", phase: "mount" } },
      ]),
    ).toEqual([]);
    expect(
      ids([...renders.slice(0, 9), { ...renders[9], timestamp: 1000 }]),
    ).toEqual([]);
    expect(
      ids([
        row("x", "COMPONENT_RENDER", 0, {
          durationMs: 16,
          elapsedUntilCommit: true,
        }),
      ]),
    ).toEqual([]);
    expect(ids([row("x", "COMPONENT_RENDER", 0, { durationMs: 16 })])).toEqual([
      "long-render",
    ]);
    expect(
      analyzeInsights(
        [...renders]
          .reverse()
          .concat({ ...renders[0], id: "old", timestamp: -3000 }),
      )[0],
    ).toMatchObject({
      ruleId: "frequent-render",
      occurrences: 10,
      firstObservedAt: 0,
      lastObservedAt: 900,
      evidenceIds: renders.map((e) => e.id),
    });
    expect(analyzeInsights(renders, { renderCount: 11 })).toEqual([]);
  });
  it.each([
    { hasQuery: true },
    { retry: true },
    { attempt: 2 },
    { polling: true },
    { background: true },
    { method: "POST" },
    { method: "HEAD" },
    { url: "/path?q=x" },
  ])("does not infer duplicates for %o", (extra) => {
    const b = get("b", 10);
    expect(
      ids([root, get("a", 1), { ...b, metadata: { ...b.metadata, ...extra } }]),
    ).toEqual([]);
  });
  it("requires same-scope overlap inside the duplicate window", () => {
    const a = get("a", 1),
      b = get("b", 500);
    expect(ids([root, a, b, done("a", 600)])).toEqual(["duplicate-get"]);
    expect(ids([root, a, { ...b, timestamp: 501 }])).toEqual([]);
    expect(ids([root, a, done("a", 12), b])).toEqual([]);
    expect(ids([root, a, done("a", 12, 503), b])).toEqual(["failed-request"]);
    expect(ids([root, a, { ...b, traceId: "other" }])).toEqual([]);
    expect(ids([root, a, { ...b, parentId: "other" }])).toEqual([]);
    expect(
      ids([
        root,
        a,
        b,
        row("abort", "NETWORK_ERROR", 550, { aborted: true }, "a"),
      ]),
    ).toEqual([]);
  });
  it("requires three distinct complete sibling reads with a retained root and no overlap", () => {
    expect(analyzeInsights(chain)[0]).toMatchObject({
      ruleId: "sequential-requests",
      confidence: "inferred",
      occurrences: 3,
      evidenceIds: chain.slice(1).map((e) => e.id),
    });
    expect(ids(chain.slice(1))).toEqual([]);
    expect(ids(chain.slice(0, -1))).toEqual([]);
    expect(
      ids(chain.map((e) => (e.id === "b" ? { ...e, timestamp: 400 } : e))),
    ).toEqual([]);
    expect(ids(chain.map((e) => (e.id === "b" ? get("b", 402) : e)))).toEqual(
      [],
    );
    expect(
      ids(chain.map((e) => (e.id === "b" ? { ...e, timestamp: 602 } : e))),
    ).toEqual([]);
    expect(analyzeInsights(chain, { sequentialMs: 1203 })).toEqual([]);
  });
  it("requires a list result and matching lookups under the same browser request", () => {
    expect(analyzeInsights(n1)[0]).toMatchObject({
      ruleId: "n-plus-one",
      confidence: "inferred",
      evidenceIds: ["seed", "b", "c", "d"],
    });
    expect(ids(n1.slice(2))).toEqual([]);
    expect(ids(n1.filter((e) => e !== seed))).toEqual([]);
    for (const patch of [
      { parentId: "other" },
      { metadata: { lookupId: "lookup-2", server: true } },
      { duration: 15 },
      { traceId: "other" },
    ])
      expect(
        ids(n1.map((e) => (e.id === "d" ? { ...e, ...patch } : e))),
      ).toEqual([]);
  });
  it("preserves structural evidence through redacted reports and collector projection, without recursive input", () => {
    const events = [...n1, ...renders, get("dup", 30), done("a", 100, 500)];
    const before = JSON.stringify(events);
    const findings = analyzeInsights(events);
    expect(findings).toHaveLength(4);
    expect(findings.every(isTraceFinding)).toBe(true);
    expect(JSON.stringify(findings)).not.toContain("private");
    expect(
      analyzeInsights(
        parseDiagnosticReport(createDiagnosticReport(events)).events,
      ),
    ).toEqual(findings);
    expect(
      analyzeInsights(events.map((e) => projectTraceEvent(e, "collector"))),
    ).toEqual(findings);
    expect(
      analyzeInsights(events, {
        disabled: Object.values(findings).map((f) => f.ruleId),
      }),
    ).toEqual([]);
    expect(JSON.stringify(events)).toEqual(before);
    expect(Object.keys(insightRules)).toHaveLength(8);
  });
  it("uses scoped snapshot outcomes and producer monotonic timing when clocks disagree", () => {
    const scope = {
      projectId: "shop",
      sessionId: "demo",
      generation: 4,
      traceId: "t",
    };
    const base = { ...scope, schemaVersion: 1 as const, producerId: "web" };
    const rows: StructuredTraceEvent[] = [
      {
        ...get("a", 1),
        ...base,
        sequence: 0,
        monotonicMs: 0,
        operation: {
          phase: "start",
          kind: "request",
          label: "GET",
          spanId: "s",
        },
      },
      {
        ...done("a", 5),
        ...base,
        sequence: 1,
        monotonicMs: 1200,
        operation: { phase: "finish", outcome: "failure", spanId: "s" },
      },
    ];
    const snapshot = buildTraceSnapshot(
      { ...scope, rootKind: "interaction" },
      rows,
    );
    const findings = analyzeInsights(snapshot);
    expect(findings.map((f) => f.ruleId)).toEqual([
      "failed-request",
      "slow-request",
    ]);
    for (const f of findings) expect(f).toMatchObject(scope);
  });
});

it("does not combine commits across a reload or sibling requests without a common retained root", () => {
  expect(
    analyzeInsights([
      ...renders.slice(0, 5),
      row("new", "APP_START", 450),
      ...renders.slice(5),
    ]),
  ).toEqual([]);
  expect(analyzeInsights([get("a", 1), get("b", 2)])).toEqual([]);
});
it("handles legacy source-only renders as inferred and ignores duplicate deliveries", () => {
  const legacy = renders.map((r) => ({ ...r, metadata: {}, source: "App" }));
  expect(analyzeInsights([...legacy, ...legacy])).toMatchObject([
    { confidence: "inferred", occurrences: 10 },
  ]);
});
it("discards nonstructural identity values before sharing", () => {
  for (const destination of [
    "history",
    "report",
    "collector",
    "mcp",
  ] as const) {
    for (const e of [seed, get("a", 1), renders[0]]) {
      expect(
        JSON.stringify(
          projectTraceEvent(
            {
              ...e,
              metadata: {
                lookupId: "unsafe",
                endpointId: "unsafe",
                instanceId: "unsafe",
                rowCount: "unsafe",
              },
            },
            destination,
          ),
        ),
      ).not.toContain("unsafe");
    }
  }
});
