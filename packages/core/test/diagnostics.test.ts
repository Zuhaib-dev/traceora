import { describe, expect, it } from "vitest";
import {
  createDiagnosticReport,
  parseDiagnosticReport,
  analyzeTracePerformance,
} from "../src/diagnostics";
import { TraceEvent } from "../src/types";

const event: TraceEvent = {
  id: "event-1",
  type: "NETWORK_RESPONSE",
  timestamp: 1000,
  duration: 1200,
  traceId: "trace1",
  metadata: { url: "/api/users", token: "secret", method: "GET" },
};

describe("diagnostic reports", () => {
  it("creates a portable report with sanitized values and validates imports", () => {
    const report = createDiagnosticReport([event]);
    expect(report.format).toBe("traceora-report");
    expect(report.events[0].metadata?.token).toBe("[REDACTED]");
    expect(parseDiagnosticReport(JSON.stringify(report)).events).toHaveLength(
      1,
    );
  });

  it("rejects unsupported and malformed reports", () => {
    expect(() => parseDiagnosticReport("{}")).toThrow("Unsupported");
    expect(() => parseDiagnosticReport("not json")).toThrow("malformed JSON");
  });

  it("reports evidence and stable event references", () => {
    const findings = analyzeTracePerformance([event]);
    expect(findings[0]).toMatchObject({
      title: "Slow network request",
      eventIds: ["event-1"],
    });
  });
});

it("rejects ambiguous or invalid events and overlarge files", () => {
  const report = createDiagnosticReport([event]);
  for (const patch of [
    { type: "UNSUPPORTED" },
    { timestamp: NaN },
    { duration: -5 },
    { metadata: [] },
    { source: 42 },
    { traceId: 3 },
  ]) {
    expect(() =>
      parseDiagnosticReport({ ...report, events: [{ ...event, ...patch }] }),
    ).toThrow();
  }
  expect(() =>
    parseDiagnosticReport({ ...report, events: [event, event] }),
  ).toThrow();
  expect(() => parseDiagnosticReport(" ".repeat(2097153))).toThrow(/2 MiB/);
});
it("bounds reports by UTF-8 bytes and keeps newest data", () => {
  const events = Array.from({ length: 500 }, (_, i) => ({
    ...event,
    id: String(i),
    metadata: { text: "界".repeat(2048) },
  }));
  const report = createDiagnosticReport(events);
  expect(report.eventCount).toBeLessThan(500);
  expect(report.events.at(-1)?.id).toBe("499");
  expect(Buffer.byteLength(JSON.stringify(report))).toBeLessThanOrEqual(
    2097152,
  );
  expect(parseDiagnosticReport(JSON.stringify(report)).eventCount).toBe(
    report.eventCount,
  );
});
it("redacts literal extra keys, URL credentials and query strings", () => {
  const report = createDiagnosticReport(
    [
      {
        ...event,
        metadata: {
          url: "https://user:private@example.com/path?code=private#private",
          "field[0]": "private",
          to: "/route?search=private",
        },
      },
    ],
    { redactKeys: ["FIELD[0]"] },
  );
  expect(JSON.stringify(report)).not.toContain("private");
});
it("does not label occasional renders as a burst", () => {
  const renders = Array.from({ length: 12 }, (_, i) => ({
    ...event,
    type: "COMPONENT_RENDER" as const,
    source: "App",
    duration: 1,
    timestamp: i * 1000,
  }));
  expect(analyzeTracePerformance(renders)).toEqual([]);
});

it("keeps event IDs when redacting application metadata named id", () => {
  const report = createDiagnosticReport(
    [{ ...event, metadata: { id: "private" } }],
    { redactKeys: ["id"] },
  );
  expect(report.events[0]).toMatchObject({
    id: event.id,
    metadata: { id: "[REDACTED]" },
  });
});
