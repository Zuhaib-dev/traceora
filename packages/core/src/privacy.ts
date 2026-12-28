import { sanitizeTraceData, type TraceEvent } from "./types";

export type TraceDestination =
  "live" | "history" | "report" | "collector" | "mcp" | "header" | "otel";

const methods = new Set([
  "GET",
  "HEAD",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "OPTIONS",
]);
const statuses = new Set(["error", "success", "cancelled"]);
const adapterFields: Record<string, string[]> = {
  adapter: ["tanstack", "zustand", "redux"],
  cacheKind: ["query", "mutation"],
  stage: [
    "added",
    "removed",
    "fetch",
    "pending",
    "retry",
    "invalidate",
    "error",
    "success",
    "pause",
    "continue",
    "setState",
    "write",
    "optimistic",
    "rollback",
    "commit",
  ],
  fetchStatus: ["idle", "paused", "fetching"],
  status: ["pending", "idle", "error", "success"],
};
const numeric = new Set([
  "durationMs",
  "sizeBytes",
  "renderCount",
  "status",
  "value",
]);
const flags = new Set([
  "server",
  "mocked",
  "offline",
  "ok",
  "aborted",
  "hasQuery",
  "automatic",
  "background",
  "elapsedUntilCommit",
  "mount",
  "retry",
  "polling",
  "listRead",
]);

// History keeps useful local labels but never raw URLs, payloads or stacks.
// Shared outputs use structural data only. Never spread untrusted input fields.
export function projectTraceEvent(
  event: TraceEvent,
  destination: TraceDestination,
  redactKeys: string[] = [],
): TraceEvent {
  const { id, type, timestamp, traceId, parentId, duration } = event;
  const out: TraceEvent = { id, type, timestamp };
  if (traceId !== undefined) out.traceId = traceId;
  if (parentId !== undefined) out.parentId = parentId;
  if (duration !== undefined) out.duration = duration;
  const local =
    destination === "live" ||
    destination === "header" ||
    destination === "history";
  if (local && event.source !== undefined) {
    const label = sanitizeTraceData(event.source.slice(0, 256)) as string;
    out.source =
      destination === "history" && /[/\\@?#]|\[REDACTED\]/.test(label)
        ? type
        : label;
  }
  if (
    event.source &&
    [
      "fetch",
      "window.fetch",
      "XMLHttpRequest",
      "HistoryAPI",
      "React tree",
    ].includes(event.source)
  )
    out.source = event.source;
  if (
    type === "USER_INTERACTION" &&
    event.metadata?.automatic === true &&
    event.source &&
    ["Click button", "Click link", "Submit form", "Navigate"].includes(
      event.source,
    )
  )
    out.source = event.source;
  if (!event.metadata) return out;
  const safe = sanitizeTraceData(event.metadata, 0, redactKeys);
  if (!safe || typeof safe !== "object" || Array.isArray(safe)) return out;
  const metadata: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(safe)) {
    if (destination === "live") {
      metadata[k] = v;
      continue;
    }
    if (
      type === "STATE_CHANGE" &&
      typeof event.metadata.adapter === "string" &&
      adapterFields.adapter.includes(event.metadata.adapter)
    ) {
      if (
        typeof v === "string" &&
        Object.hasOwn(adapterFields, k) &&
        adapterFields[k].includes(v)
      )
        metadata[k] = v;
      if (
        k === "cacheId" &&
        typeof v === "string" &&
        /^cache-[0-9]{1,12}$/.test(v)
      )
        metadata[k] = v;
      if (k === "invalidated" && typeof v === "boolean") metadata[k] = v;
      if (
        k === "attempt" &&
        typeof v === "number" &&
        Number.isSafeInteger(v) &&
        v > 0
      )
        metadata[k] = v;
    }
    if (
      (k !== "value" || type === "WEB_VITALS") &&
      numeric.has(k) &&
      typeof v === "number" &&
      Number.isFinite(v)
    )
      metadata[k] = v;
    if (
      k === "rowCount" &&
      type === "DATABASE_QUERY" &&
      typeof v === "number" &&
      Number.isSafeInteger(v) &&
      v >= 0
    )
      metadata[k] = v;
    if (
      k === "instanceId" &&
      type === "COMPONENT_RENDER" &&
      typeof v === "string" &&
      /^(tree|react-[0-9]+)$/.test(v)
    )
      metadata[k] = v;
    if (
      k === "endpointId" &&
      type === "NETWORK_REQUEST" &&
      typeof v === "string" &&
      /^endpoint-[0-9]+$/.test(v)
    )
      metadata[k] = v;
    if (
      k === "lookupId" &&
      type === "DATABASE_QUERY" &&
      typeof v === "string" &&
      /^lookup-[0-9]+$/.test(v)
    )
      metadata[k] = v;
    if (k === "attempt" && typeof v === "number" && v > 1)
      metadata.retry = true;
    if (k === "phase" && v === "mount") metadata.mount = true;
    if ((k === "name" || k === "error") && v === "AbortError")
      metadata.aborted = true;
    if (flags.has(k) && typeof v === "boolean") metadata[k] = v;
    if (k === "method" && typeof v === "string" && methods.has(v))
      metadata[k] = v;
    if (k === "status" && typeof v === "string" && statuses.has(v))
      metadata[k] = v;
    if (
      destination === "header" &&
      ["error", "message", "model", "operation", "action"].includes(k) &&
      typeof v === "string"
    )
      metadata[k] = v;
    if (
      destination === "report" &&
      v === "[REDACTED]" &&
      (redactKeys.some((key) => key.toLowerCase() === k.toLowerCase()) ||
        /^(token|password|authorization|cookie|secret|email|phone|api[-_]?key)$/i.test(
          k,
        ))
    )
      metadata[k] = v;
  }
  out.metadata = metadata;
  return out;
}
