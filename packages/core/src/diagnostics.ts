import { analyzeInsights, type InsightOptions } from "./insights";
import { projectTraceEvent } from "./privacy";
import { isTraceEvent, sanitizeTraceData, TraceEvent } from "./types";

export interface TraceoraDiagnosticReport {
  format: "traceora-report";
  version: 1;
  createdAt: string;
  eventCount: number;
  events: TraceEvent[];
}

export interface DiagnosticReportOptions {
  /** Optional extra metadata keys to redact, matched case-insensitively. */
  redactKeys?: string[];
  maxEvents?: number;
}

export const MAX_REPORT_BYTES = 2 * 1024 * 1024;
const bytes = (value: string) => new TextEncoder().encode(value).length;

export function createDiagnosticReport(
  events: TraceEvent[],
  options: DiagnosticReportOptions = {},
): TraceoraDiagnosticReport {
  return buildReport(events, options, false);
}

function buildReport(
  events: TraceEvent[],
  options: DiagnosticReportOptions,
  reading: boolean,
): TraceoraDiagnosticReport {
  const limit = Number.isFinite(options.maxEvents)
    ? Math.max(1, Math.min(5000, Math.floor(options.maxEvents!)))
    : 1000;
  const safe: TraceEvent[] = [];
  let size = 256;
  for (let i = events.length - 1; i >= 0 && safe.length < limit; i--) {
    const raw = sanitizeTraceData(events[i]) as TraceEvent;
    if (!isTraceEvent(raw)) continue;
    const event = projectTraceEvent(
      raw,
      reading ? "live" : "report",
      options.redactKeys,
    );
    // Bound input work as well as output, even when most data is suppressed.
    size +=
      Math.max(bytes(JSON.stringify(raw)), bytes(JSON.stringify(event))) + 1;
    if (size > MAX_REPORT_BYTES) break;
    safe.push(event);
  }
  return {
    format: "traceora-report",
    version: 1,
    createdAt: new Date().toISOString(),
    eventCount: safe.length,
    events: safe.reverse(),
  };
}

export function parseDiagnosticReport(
  input: unknown,
): TraceoraDiagnosticReport {
  let value = input;
  if (typeof input === "string") {
    if (input.length > MAX_REPORT_BYTES || bytes(input) > MAX_REPORT_BYTES)
      throw new Error("Report exceeds 2 MiB");
    try {
      value = JSON.parse(input);
    } catch {
      throw new Error("Invalid Traceora report: malformed JSON");
    }
  }
  const report = value as Partial<TraceoraDiagnosticReport> | null;
  if (
    report?.format !== "traceora-report" ||
    report.version !== 1 ||
    !Array.isArray(report.events)
  )
    throw new Error("Unsupported Traceora report format or version");
  const ids = new Set<string>();
  if (report.events.length > 5000)
    throw new Error("Report exceeds 5,000 events");
  for (const event of report.events) {
    if (!isTraceEvent(event) || ids.has(event.id))
      throw new Error("Invalid or duplicate event in report");
    ids.add(event.id);
  }
  const parsed = buildReport(report.events, { maxEvents: 5000 }, true);
  if (parsed.eventCount !== report.events.length)
    throw new Error("Report exceeds size limit");
  if (
    typeof report.createdAt === "string" &&
    Number.isFinite(Date.parse(report.createdAt))
  )
    parsed.createdAt = new Date(report.createdAt).toISOString();
  return parsed;
}

/** Preserve the 0.5.2 presentation shape for existing consumers. */
export function analyzeTracePerformance(
  events: TraceEvent[],
  options?: InsightOptions,
) {
  return analyzeInsights(events, options).map((f) => ({
    severity: f.severity === "info" ? ("info" as const) : ("warning" as const),
    title: f.title,
    detail: f.detail,
    eventIds: f.evidenceIds,
  }));
}
