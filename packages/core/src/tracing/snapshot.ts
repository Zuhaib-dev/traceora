import { sanitizeTraceData } from "../types";
import type {
  StructuredTraceEvent,
  TraceDescriptor,
  TraceOperation,
  TraceSnapshot,
  SpanLink,
} from "./records";
import {
  isStructuredTraceEvent,
  isTraceDescriptor,
  sameScope,
} from "./validate";

export interface TraceSnapshotOptions {
  includeInferred?: boolean;
  /** Current monotonic time for each live producer. Omit for a finished recording. */
  clocks?: ReadonlyMap<string, number>;
  idleMs?: number;
}

type Pair = { start?: StructuredTraceEvent; finish?: StructuredTraceEvent };

function checkCycles(parents: Map<string, string>) {
  const done = new Set<string>();
  for (const id of parents.keys()) {
    const path = new Set<string>();
    let cursor: string | undefined = id;
    while (cursor !== undefined && parents.has(cursor) && !done.has(cursor)) {
      if (path.has(cursor)) throw new Error("Cyclic trace ancestry");
      path.add(cursor);
      cursor = parents.get(cursor);
    }
    for (const item of path) done.add(item);
  }
}

// Compare sanitized records only on duplicate delivery. Object key order can
// change during transport, whereas array order is significant.
function equivalent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) =>
        Object.hasOwn(b, key) &&
        equivalent(Reflect.get(a, key), Reflect.get(b, key)),
    )
  );
}

function safeText(value: string) {
  return sanitizeTraceData(value.slice(0, 256)) as string;
}

function copyLink(link: SpanLink): SpanLink {
  const common = {
    reason: safeText(link.reason),
    evidenceIds: [...link.evidenceIds],
  };
  return link.confidence === "unknown"
    ? { ...common, confidence: "unknown" }
    : { ...common, confidence: link.confidence, spanId: link.spanId };
}

// Copy only known fields. In particular, an input parentSpanId cannot bypass link validation.
function copyEvent(
  e: StructuredTraceEvent,
  includeInferred: boolean,
): StructuredTraceEvent {
  const event: StructuredTraceEvent = {
    schemaVersion: 1,
    projectId: e.projectId,
    sessionId: e.sessionId,
    generation: e.generation,
    traceId: e.traceId,
    producerId: e.producerId,
    sequence: e.sequence,
    id: e.id,
    type: e.type,
    timestamp: e.timestamp,
  };
  if (e.source !== undefined) event.source = safeText(e.source);
  if (e.parentId !== undefined) event.parentId = e.parentId;
  if (e.duration !== undefined) event.duration = e.duration;
  if (e.monotonicMs !== undefined) event.monotonicMs = e.monotonicMs;
  if (e.metadata)
    event.metadata = sanitizeTraceData(e.metadata) as Record<string, unknown>;
  const op = e.operation;
  if (!op) return event;
  if (op.phase === "finish") {
    event.operation = {
      phase: "finish",
      spanId: op.spanId,
      outcome: op.outcome,
    };
  } else {
    const common = {
      spanId: op.spanId,
      kind: op.kind,
      label: safeText(op.label),
    };
    event.operation =
      op.phase === "start"
        ? { ...common, phase: "start" }
        : { ...common, phase: "complete", outcome: op.outcome };
    if (op.link && (includeInferred || op.link.confidence !== "inferred"))
      event.operation.link = copyLink(op.link);
  }
  return event;
}

function operationFor(
  { start, finish }: Pair,
  options: TraceSnapshotOptions,
): TraceOperation {
  const op = start?.operation;
  if (!start || !op || op.phase === "finish")
    throw new Error("Expected a span start");
  const result: TraceOperation = {
    traceId: start.traceId,
    producerId: start.producerId,
    spanId: op.spanId,
    kind: op.kind,
    label: op.label,
    startedAt: start.timestamp,
    status: "incomplete",
    eventIds: [start.id],
  };
  if (op.link) result.link = op.link;
  if (op.link?.confidence === "confirmed") result.parentSpanId = op.link.spanId;
  if (op.phase === "complete") {
    result.status = op.outcome;
    result.startedAt -= start.duration ?? 0;
    result.durationMs = start.duration;
  } else if (finish?.operation?.phase === "finish") {
    if (
      start.producerId !== finish.producerId ||
      finish.sequence <= start.sequence
    )
      throw new Error("Invalid span producer or sequence");
    result.eventIds.push(finish.id);
    result.status = finish.operation.outcome;
    result.durationMs = finish.duration;
    if (start.monotonicMs !== undefined && finish.monotonicMs !== undefined) {
      const elapsed = finish.monotonicMs - start.monotonicMs;
      if (elapsed < 0) throw new Error("Monotonic clock moved backwards");
      result.durationMs = elapsed;
    }
  } else {
    const now = options.clocks?.get(start.producerId);
    if (now !== undefined && start.monotonicMs !== undefined) {
      if (!Number.isFinite(now) || now < start.monotonicMs)
        throw new Error("Invalid producer clock");
      if (now - start.monotonicMs < (options.idleMs ?? 30000))
        result.status = "running";
    }
  }
  return result;
}

/** Fold one trace from a bounded snapshot. Redeliveries reuse the same identity.
 * Rebuild with late events to resolve gaps without changing the previous snapshot. */
export function buildTraceSnapshot(
  trace: TraceDescriptor,
  input: readonly StructuredTraceEvent[],
  options: TraceSnapshotOptions = {},
): TraceSnapshot {
  if (!isTraceDescriptor(trace) || !input.length)
    throw new Error("Invalid or empty trace");
  if (
    options.idleMs !== undefined &&
    (!Number.isFinite(options.idleMs) || options.idleMs <= 0)
  )
    throw new Error("Invalid idle window");
  const byId = new Map<string, StructuredTraceEvent>();
  const sequences = new Set<string>();
  const spans = new Map<string, Pair>();
  const parents = new Map<string, string>();
  const gaps = new Set<TraceSnapshot["gaps"][number]>(trace.gaps);
  for (const raw of input) {
    if (
      !isStructuredTraceEvent(raw) ||
      !sameScope(raw, trace) ||
      raw.traceId !== trace.traceId
    )
      throw new Error("Invalid event or mismatched trace scope");
    const event = copyEvent(raw, options.includeInferred !== false);
    const previous = byId.get(event.id);
    if (previous) {
      if (!equivalent(previous, event)) throw new Error("Conflicting event ID");
      continue;
    }
    const sequence = event.producerId + ":" + event.sequence;
    if (sequences.has(sequence)) throw new Error("Duplicate producer sequence");
    sequences.add(sequence);
    byId.set(event.id, event);
    if (event.parentId) parents.set(event.id, event.parentId);
  }
  checkCycles(parents);
  for (const parent of parents.values())
    if (!byId.has(parent)) gaps.add("missing-parent");

  const events = [...byId.values()].sort(
    (a, b) =>
      a.timestamp - b.timestamp ||
      (a.producerId === b.producerId
        ? a.sequence - b.sequence
        : a.producerId < b.producerId
          ? -1
          : 1),
  );
  for (const event of events) {
    const op = event.operation;
    if (!op) continue;
    const pair = spans.get(op.spanId) ?? {};
    if (op.phase === "finish") {
      if (pair.finish || pair.start?.operation?.phase === "complete")
        throw new Error("Duplicate span finish");
      pair.finish = event;
    } else {
      if (pair.start || (pair.finish && op.phase === "complete"))
        throw new Error("Duplicate span start or completion");
      pair.start = event;
    }
    spans.set(op.spanId, pair);
  }

  const operations: TraceOperation[] = [];
  const spanParents = new Map<string, string>();
  for (const pair of spans.values()) {
    if (!pair.start) {
      gaps.add("missing-start");
      continue;
    }
    const op = operationFor(pair, options);
    if (op.status === "incomplete") gaps.add("missing-finish");
    if (op.link?.evidenceIds.some((id) => !byId.has(id)))
      gaps.add("missing-evidence");
    if (op.parentSpanId) {
      spanParents.set(op.spanId, op.parentSpanId);
      if (!spans.get(op.parentSpanId)?.start) gaps.add("missing-parent");
    }
    operations.push(op);
  }
  checkCycles(spanParents);
  return {
    projectId: trace.projectId,
    sessionId: trace.sessionId,
    generation: trace.generation,
    traceId: trace.traceId,
    rootKind: trace.rootKind,
    outcome: trace.outcome ?? "unknown",
    firstObservedAt: events[0].timestamp,
    lastObservedAt: events[events.length - 1].timestamp,
    events,
    operations,
    gaps: [...gaps].sort(),
  };
}
