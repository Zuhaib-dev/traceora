import { expect, it, vi } from "vitest";
import {
  projectTraceEvent,
  createDiagnosticReport,
  parseDiagnosticReport,
  toOpenTelemetrySpans,
  EventEmitter,
  EventStore,
  instrumentStore,
  traceoraRedux,
  type TraceEvent,
} from "../src";

const raw: TraceEvent = {
  type: "NETWORK_REQUEST",
  id: "e1",
  traceId: "t1",
  parentId: "root",
  timestamp: 10,
  source: "GET /reset/sentinel?password=sentinel",
  metadata: {
    url: "https://app.test/profile/sentinel",
    method: "GET",
    status: 200,
    ok: true,
    requestHeaders: { cookie: "sentinel" },
    replayConfig: { body: "sentinel" },
    payload: { nested: "sentinel" },
    prevState: { profile: "sentinel" },
    args: "sentinel",
    query: "sentinel",
    stack: "sentinel",
    frames: [{ fileName: "sentinel" }],
    "sentinel-key": "value",
    value: "sentinel",
    operation: "sentinel",
    message: "sentinel",
  },
};
it.each(["history", "report", "collector", "mcp", "otel"] as const)(
  "projects only permitted evidence for %s",
  (target) => {
    const event = projectTraceEvent(raw, target);
    expect(event).toMatchObject({
      id: "e1",
      traceId: "t1",
      parentId: "root",
      metadata: { method: "GET", status: 200, ok: true },
    });
    expect(JSON.stringify(event)).not.toContain("sentinel");
    expect(raw.metadata?.query).toBe("sentinel");
  },
);
it("preserves imported details locally but reapplies the sharing policy", () => {
  const report = parseDiagnosticReport({
    format: "traceora-report",
    version: 1,
    events: [raw],
  });
  expect(report.events[0].metadata?.query).toBe("sentinel");
  expect(JSON.stringify(createDiagnosticReport(report.events))).not.toContain(
    "sentinel",
  );
  expect(JSON.stringify(toOpenTelemetrySpans(report.events))).not.toContain(
    "sentinel",
  );
});
it("does not export labels or untrusted extension properties", () => {
  const event = {
    ...raw,
    source: "arbitrary sentinel",
    unapproved: "sentinel",
  };
  expect(JSON.stringify(projectTraceEvent(event, "mcp"))).not.toContain(
    "sentinel",
  );
  expect(projectTraceEvent(raw, "header").metadata).not.toHaveProperty("args");
  expect(projectTraceEvent(raw, "live").source).not.toContain("sentinel");
});
it("redacts credentials before storage without retaining whole stores or redux payloads", () => {
  const emitter = new EventEmitter(new EventStore());
  emitter.emit({
    type: "ERROR",
    source: "sentinel@example.org",
    metadata: { reason: "Bearer sentinel", nested: { password: "sentinel" } },
  });
  const state = { customer: "sentinel" };
  const store = {
    getState: () => state,
    subscribe: (notify: () => void) => {
      notify();
      return vi.fn();
    },
  };
  instrumentStore(store, emitter)();
  const dispatch = traceoraRedux(emitter)({})(() => 42);
  expect(dispatch({ type: "change", payload: state })).toBe(42);
  expect(JSON.stringify(emitter.getAll())).not.toContain("sentinel");
  expect(emitter.getAll()[2].metadata?.action).toBe("change");
});
