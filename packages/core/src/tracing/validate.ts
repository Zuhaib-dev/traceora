import { isTraceEvent } from "../types";
import type {
  StructuredTraceEvent,
  TraceDescriptor,
  TraceFinding,
  TraceProducer,
  TraceScope,
} from "./records";

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
const id = (v: unknown): v is string =>
  typeof v === "string" && /^[\w.-]{1,128}$/.test(v);
const text = (v: unknown) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= 256;
const count = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const time = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 8.64e15;
const oneOf = (v: unknown, ...options: string[]) =>
  typeof v === "string" && options.includes(v);
const outcome = (v: unknown) =>
  oneOf(v, "success", "failure", "cancelled", "unknown");
const ids = (v: unknown) =>
  Array.isArray(v) && v.every(id) && new Set(v).size === v.length;

function scoped(v: Record<string, unknown>) {
  return id(v.projectId) && id(v.sessionId) && count(v.generation);
}
export function sameScope(a: TraceScope, b: TraceScope) {
  return (
    a.projectId === b.projectId &&
    a.sessionId === b.sessionId &&
    a.generation === b.generation
  );
}

export function isTraceProducer(v: unknown): v is TraceProducer {
  return (
    object(v) &&
    scoped(v) &&
    id(v.producerId) &&
    id(v.instanceId) &&
    oneOf(v.runtime, "browser", "server", "test", "legacy") &&
    text(v.runtimeVersion) &&
    time(v.startedAt) &&
    ids(v.capabilities)
  );
}
export function isTraceDescriptor(v: unknown): v is TraceDescriptor {
  return (
    object(v) &&
    scoped(v) &&
    id(v.traceId) &&
    oneOf(v.rootKind, "interaction", "background", "server", "unknown") &&
    (v.outcome === undefined || outcome(v.outcome)) &&
    (v.gaps === undefined ||
      (Array.isArray(v.gaps) &&
        v.gaps.every((g) => oneOf(g, "truncated", "evicted", "disconnected"))))
  );
}

function validLink(v: unknown, self: unknown) {
  if (!object(v) || !text(v.reason) || !ids(v.evidenceIds)) return false;
  if (v.confidence === "unknown") return v.spanId === undefined;
  return (
    oneOf(v.confidence, "confirmed", "inferred") &&
    id(v.spanId) &&
    v.spanId !== self &&
    Array.isArray(v.evidenceIds) &&
    v.evidenceIds.length > 0
  );
}

export function isStructuredTraceEvent(v: unknown): v is StructuredTraceEvent {
  if (
    !object(v) ||
    !isTraceEvent(v) ||
    !scoped(v) ||
    v.schemaVersion !== 1 ||
    !id(v.traceId) ||
    !id(v.producerId) ||
    !count(v.sequence) ||
    v.parentId === v.id ||
    (v.monotonicMs !== undefined && (!time(v.monotonicMs) || v.monotonicMs < 0))
  )
    return false;
  const op = v.operation;
  if (op === undefined) return true;
  if (!object(op) || !id(op.spanId)) return false;
  if (op.phase === "finish")
    return (
      outcome(op.outcome) &&
      op.link === undefined &&
      op.kind === undefined &&
      op.label === undefined
    );
  if (
    !oneOf(op.kind, "request", "database", "server", "render", "custom") ||
    !text(op.label) ||
    (op.link !== undefined && !validLink(op.link, op.spanId))
  )
    return false;
  if (op.phase === "start")
    return op.outcome === undefined && v.duration === undefined;
  return (
    op.phase === "complete" &&
    outcome(op.outcome) &&
    time(v.timestamp - (v.duration ?? 0))
  );
}

export function isTraceFinding(v: unknown): v is TraceFinding {
  return (
    object(v) &&
    scoped(v) &&
    id(v.traceId) &&
    id(v.ruleId) &&
    count(v.ruleVersion) &&
    v.ruleVersion > 0 &&
    oneOf(v.severity, "info", "warning", "error") &&
    oneOf(v.confidence, "confirmed", "inferred", "unknown") &&
    Array.isArray(v.evidenceIds) &&
    v.evidenceIds.length > 0 &&
    ids(v.evidenceIds) &&
    text(v.remediation) &&
    count(v.occurrences) &&
    v.occurrences > 0 &&
    time(v.firstObservedAt) &&
    time(v.lastObservedAt) &&
    v.firstObservedAt <= v.lastObservedAt
  );
}
