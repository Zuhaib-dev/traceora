import { isTraceEvent, type TraceEvent } from "../types";
import type {
  SpanObservation,
  StructuredTraceEvent,
  TraceDescriptor,
  TraceOutcome,
  TraceProducer,
  TraceSnapshot,
} from "./records";
import { buildTraceSnapshot } from "./snapshot";
import { isTraceProducer } from "./validate";

function outcome(event: TraceEvent): TraceOutcome {
  const m = event.metadata;
  const status = typeof m?.status === "number" ? m.status : undefined;
  if (
    m?.aborted === true ||
    m?.name === "AbortError" ||
    m?.error === "AbortError" ||
    m?.status === "cancelled"
  )
    return "cancelled";
  if (
    event.type === "NETWORK_ERROR" ||
    m?.ok === false ||
    m?.status === "error" ||
    (status !== undefined && status >= 400)
  )
    return "failure";
  if (
    m?.ok === true ||
    m?.status === "success" ||
    (status !== undefined && status >= 200 && status < 300)
  )
    return "success";
  return "unknown";
}

function observation(
  e: TraceEvent,
  byId: Map<string, TraceEvent>,
): SpanObservation | undefined {
  const parent = e.parentId ? byId.get(e.parentId) : undefined;
  // Headers can attach a server response to the *browser* request as
  // context. That response cannot close the browser request itself.
  const sameRuntime =
    Boolean(parent?.metadata?.server) === Boolean(e.metadata?.server);
  if (e.type === "NETWORK_RESPONSE" || e.type === "NETWORK_ERROR") {
    // A response without a request ID must not be paired by URL or proximity.
    if (
      e.parentId &&
      (!parent || (parent.type === "NETWORK_REQUEST" && sameRuntime))
    )
      return { phase: "finish", spanId: e.parentId, outcome: outcome(e) };
    return undefined;
  }
  const label = e.source?.trim().slice(0, 256) || e.type;
  let operation: SpanObservation;
  if (e.type === "NETWORK_REQUEST") {
    operation = { phase: "start", kind: "request", spanId: e.id, label };
  } else {
    const kind =
      e.type === "DATABASE_QUERY"
        ? "database"
        : e.type === "SERVER_ACTION"
          ? "server"
          : e.type === "COMPONENT_RENDER" || e.type === "COMPONENT_MOUNT"
            ? "render"
            : undefined;
    if (!kind) return undefined;
    operation = {
      phase: "complete",
      kind,
      spanId: e.id,
      label,
      outcome: outcome(e),
    };
  }
  if (parent?.type === "NETWORK_REQUEST") {
    operation.link = {
      confidence: "confirmed",
      spanId: parent.id,
      reason: "legacy request parent",
      evidenceIds: [parent.id, e.id],
    };
  }
  return operation;
}

/** Import one v0.5.2 buffer. Array order is the only available producer sequence.
 * Keep untraced points independent, even if an event ID equals a real trace ID. */
export function readLegacyTraces(
  events: readonly TraceEvent[],
  producer: TraceProducer,
): TraceSnapshot[] {
  if (!isTraceProducer(producer) || producer.runtime !== "legacy")
    throw new Error("Expected a legacy producer");
  const groups = new Map<string, StructuredTraceEvent[]>();
  const seen = new Set<string>();
  const reserved = new Set<string>();
  for (const event of events) {
    if (!isTraceEvent(event) || "schemaVersion" in event || seen.has(event.id))
      throw new Error("Invalid or duplicate legacy event");
    seen.add(event.id);
    if (event.traceId) reserved.add(event.traceId);
  }

  let suffix = 0;
  const { projectId, sessionId, generation, producerId } = producer;
  const scope = { projectId, sessionId, generation };
  for (const [sequence, e] of events.entries()) {
    let traceId = e.traceId;
    if (!traceId) {
      traceId = e.id;
      if (reserved.has(traceId)) {
        do {
          traceId = "unassociated_" + suffix++;
        } while (reserved.has(traceId) || seen.has(traceId));
        reserved.add(traceId);
      }
    }
    const group = groups.get(traceId) ?? [];
    const event: StructuredTraceEvent = {
      ...scope,
      traceId,
      producerId,
      sequence,
      schemaVersion: 1,
      id: e.id,
      type: e.type,
      timestamp: e.timestamp,
      source: e.source,
      parentId: e.parentId,
      metadata: e.metadata,
      duration: e.duration,
    };
    group.push(event);
    groups.set(traceId, group);
  }
  const traces: TraceSnapshot[] = [];
  for (const [traceId, group] of groups) {
    const local = new Map(group.map((e) => [e.id, e]));
    let rootKind: TraceDescriptor["rootKind"] = "unknown";
    for (const event of group) {
      const op = observation(event, local);
      if (op) event.operation = op;
      if (op?.phase === "start") delete event.duration;
      if (op?.phase === "complete" && event.duration === undefined) {
        const ms = event.metadata?.durationMs;
        if (typeof ms === "number" && Number.isFinite(ms) && ms >= 0)
          event.duration = ms;
      }
      if (
        rootKind === "unknown" &&
        event.type === "NETWORK_REQUEST" &&
        !event.parentId &&
        event.metadata?.background === true
      )
        rootKind = "background";
      if (
        rootKind === "unknown" &&
        event.type === "USER_INTERACTION" &&
        !event.parentId
      ) {
        const m = event.metadata;
        // 0.5.2 created a synthetic interaction for a standalone network call.
        rootKind =
          typeof m?.method === "string" &&
          typeof m.url === "string" &&
          event.source === m.method + " " + m.url
            ? "background"
            : "interaction";
      }
    }
    const snapshot = buildTraceSnapshot({ ...scope, traceId, rootKind }, group);
    if (
      group.some(
        (e) =>
          (e.type === "NETWORK_RESPONSE" || e.type === "NETWORK_ERROR") &&
          !e.operation,
      ) &&
      !snapshot.gaps.includes("missing-start")
    )
      snapshot.gaps.push("missing-start");
    traces.push(snapshot);
  }
  return traces;
}
