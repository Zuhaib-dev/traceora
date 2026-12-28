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

/** Suggest likely bottlenecks using transparent thresholds and evidence. */
export function analyzeTracePerformance(events: TraceEvent[]) {
  const findings: Array<{
    severity: "warning" | "info";
    title: string;
    detail: string;
    eventIds: string[];
  }> = [];
  for (const event of events) {
    const duration = Number(event.duration ?? event.metadata?.durationMs);
    if (!Number.isFinite(duration)) continue;
    if (event.type === "DATABASE_QUERY" && duration >= 500)
      findings.push({
        severity: "warning",
        title: "Slow database query",
        detail: `${event.source ?? "Query"} took ${Math.round(duration)} ms.`,
        eventIds: [event.id],
      });
    if (event.type === "NETWORK_RESPONSE" && duration >= 1000)
      findings.push({
        severity: "warning",
        title: "Slow network request",
        detail: `${String(event.metadata?.method ?? "Request")} ${String(event.metadata?.url ?? "")} took ${Math.round(duration)} ms.`,
        eventIds: [event.id],
      });
    if (
      (event.type === "COMPONENT_RENDER" || event.type === "COMPONENT_MOUNT") &&
      duration >= 16
    )
      findings.push({
        severity: "info",
        title: "Long component render",
        detail: `${event.source ?? "Component"} took ${Math.round(duration * 100) / 100} ms to render.`,
        eventIds: [event.id],
      });
  }
  const renderGroups = new Map<string, TraceEvent[]>();
  for (const event of events)
    if (event.type === "COMPONENT_RENDER" && event.source) {
      const group = renderGroups.get(event.source) ?? [];
      group.push(event);
      renderGroups.set(event.source, group);
    }
  for (const [source, renders] of renderGroups)
    if (
      renders.some(
        (e, i) => i >= 9 && e.timestamp - renders[i - 9].timestamp < 1000,
      )
    )
      findings.push({
        severity: "info",
        title: "Frequent component renders",
        detail: `${source} rendered ${renders.length} times, including 10 commits within a second. Inspect its state and props updates.`,
        eventIds: renders.map((event) => event.id),
      });
  return findings;
}
