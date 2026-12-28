import type { TraceEvent } from "../types";

/** IDs identify records within an authorized scope. They are never credentials. */
export interface TraceScope {
  projectId: string;
  sessionId: string;
  generation: number;
}

export interface TraceProducer extends TraceScope {
  producerId: string;
  instanceId: string;
  runtime: "browser" | "server" | "test" | "legacy";
  runtimeVersion: string;
  startedAt: number;
  capabilities: string[];
}

export type TraceOutcome = "success" | "failure" | "cancelled" | "unknown";
export type TraceGap = "truncated" | "evicted" | "disconnected";

export interface TraceDescriptor extends TraceScope {
  traceId: string;
  rootKind: "interaction" | "background" | "server" | "unknown";
  /** Only an explicit outcome closes the trace. A child failure can be handled. */
  outcome?: TraceOutcome;
  gaps?: TraceGap[];
}

export type SpanLink = {
  reason: string;
  evidenceIds: string[];
} & (
  | { confidence: "confirmed" | "inferred"; spanId: string }
  | { confidence: "unknown"; spanId?: never }
);

export type OperationKind =
  "request" | "database" | "server" | "render" | "custom";
export type OperationStatus = TraceOutcome | "running" | "incomplete";

type Start = { kind: OperationKind; label: string; link?: SpanLink };
type End = { outcome: TraceOutcome };
export type SpanObservation = { spanId: string } & (
  | ({ phase: "start" } & Start)
  | ({ phase: "finish" } & End)
  | ({ phase: "complete" } & Start & End)
);

/** A point event may have no span. parentId always refers to an event. */
export interface StructuredTraceEvent extends TraceEvent, TraceScope {
  schemaVersion: 1;
  traceId: string;
  producerId: string;
  sequence: number;
  /** Milliseconds from this producer's monotonic clock, never a wall timestamp. */
  monotonicMs?: number;
  operation?: SpanObservation;
}

export interface TraceOperation {
  traceId: string;
  producerId: string;
  spanId: string;
  parentSpanId?: string;
  link?: SpanLink;
  kind: OperationKind;
  label: string;
  startedAt: number;
  durationMs?: number;
  status: OperationStatus;
  eventIds: string[];
}

export interface TraceSnapshot extends Omit<TraceDescriptor, "gaps"> {
  outcome: TraceOutcome;
  firstObservedAt: number;
  lastObservedAt: number;
  events: StructuredTraceEvent[];
  operations: TraceOperation[];
  gaps: (
    | TraceGap
    | "missing-parent"
    | "missing-start"
    | "missing-finish"
    | "missing-evidence"
  )[];
}

export interface TraceFinding extends TraceScope {
  traceId: string;
  ruleId: string;
  ruleVersion: number;
  severity: "info" | "warning" | "error";
  confidence: "confirmed" | "inferred" | "unknown";
  evidenceIds: string[];
  remediation: string;
  occurrences: number;
  firstObservedAt: number;
  lastObservedAt: number;
}
