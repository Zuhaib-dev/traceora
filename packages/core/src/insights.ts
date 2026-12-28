import type { TraceEvent } from "./types";
import type {
  TraceFinding,
  TraceSnapshot,
  TraceScope,
  StructuredTraceEvent,
} from "./tracing/records";

export const insightRules = {
  "failed-request": [
    "Failed request",
    "Inspect the response status and server events before retrying.",
  ],
  "duplicate-get": [
    "Possible duplicate GET",
    "Check whether the callers can share an in-flight request or cache entry.",
  ],
  "frequent-render": [
    "Frequent component renders",
    "Inspect prop identity, subscriptions and effects for unnecessary updates.",
  ],
  "slow-request": [
    "Slow network request",
    "Compare the browser timing with server work and response size.",
  ],
  "slow-query": [
    "Slow database query",
    "Review the query plan, indexes and result size.",
  ],
  "long-render": [
    "Long component render",
    "Profile the commit and isolate expensive component work.",
  ],
  "n-plus-one": [
    "Possible N+1 queries",
    "Check for a lookup inside a loop. Consider batching or eager loading.",
  ],
  "sequential-requests": [
    "Sequential requests",
    "Check dependencies before running independent reads in parallel.",
  ],
} as const;
export type InsightRule = keyof typeof insightRules;
export interface InsightOptions {
  disabled?: readonly InsightRule[];
  slowRequestMs?: number;
  slowQueryMs?: number;
  longRenderMs?: number;
  renderCount?: number;
  duplicateWindowMs?: number;
  sequentialMs?: number;
}
export interface Insight extends TraceFinding {
  ruleId: InsightRule;
  title: string;
  detail: string;
}
const local: TraceScope = {
  projectId: "local",
  sessionId: "local",
  generation: 0,
};
function positive(n: number | undefined, fallback: number) {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : fallback;
}
function duration(e: TraceEvent) {
  const value = e.duration ?? e.metadata?.durationMs;
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}
function cancelled(e: TraceEvent) {
  const m = e.metadata;
  return (
    m?.aborted === true ||
    m?.status === "cancelled" ||
    m?.name === "AbortError" ||
    m?.error === "AbortError"
  );
}
export function failedRequest(e: TraceEvent) {
  if (cancelled(e)) return false;
  if (e.type === "NETWORK_ERROR") return true;
  if (e.type !== "NETWORK_RESPONSE") return false;
  const status = e.metadata?.status;
  return typeof status === "number"
    ? status >= 400
    : status === "error" || e.metadata?.ok === false;
}
function exclude(e: TraceEvent) {
  const m = e.metadata;
  return (
    cancelled(e) ||
    m?.mocked === true ||
    m?.retry === true ||
    m?.polling === true ||
    (typeof m?.attempt === "number" && m.attempt > 1)
  );
}
function endpoint(e: TraceEvent) {
  const m = e.metadata;
  if (
    m?.hasQuery ||
    m?.method !== "GET" ||
    exclude(e) ||
    (typeof m.url === "string" && /[?#]/.test(m.url))
  )
    return;
  if (typeof m.endpointId === "string") return m.endpointId;
  if (typeof m.url === "string" && m.url && !/[?#]|\[REDACTED\]/i.test(m.url))
    return m.url;
}
function producer(e: TraceEvent) {
  return (
    (e as Partial<StructuredTraceEvent>).producerId ??
    (e.metadata?.server ? "server" : "browser")
  );
}
const order = (a: TraceEvent, b: TraceEvent) => a.timestamp - b.timestamp;
type Read = { start: TraceEvent; end?: TraceEvent; key: string };
function add<T>(map: Map<string, T[]>, key: string, value: T) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** Analyze one session generation or a single structured snapshot without mutating it. */
export function analyzeInsights(
  input: readonly TraceEvent[] | TraceSnapshot,
  options: InsightOptions = {},
  scope: TraceScope = local,
): Insight[] {
  const snapshot = "events" in input ? input : undefined;
  const events: readonly TraceEvent[] =
    "events" in input ? input.events : input;
  const { projectId, sessionId, generation } = snapshot ?? scope;
  const disabled = new Set(options.disabled);
  const slowRequest = positive(options.slowRequestMs, 1000),
    slowQuery = positive(options.slowQueryMs, 500),
    longRender = positive(options.longRenderMs, 16);
  const burst = Math.max(2, Math.ceil(positive(options.renderCount, 10)));
  const duplicateWindow = positive(options.duplicateWindowMs, 500);
  const results: Insight[] = [];
  function report(
    ruleId: InsightRule,
    rows: TraceEvent[],
    detail: string,
    occurrences = 1,
    inferred = false,
  ) {
    if (disabled.has(ruleId)) return;
    const [title, remediation] = insightRules[ruleId];
    const first = rows[0];
    results.push({
      projectId,
      sessionId,
      generation,
      traceId: first.traceId ?? first.id,
      ruleId,
      ruleVersion: 1,
      severity:
        ruleId === "failed-request"
          ? "error"
          : inferred || ruleId === "long-render"
            ? "info"
            : "warning",
      confidence: inferred ? "inferred" : "confirmed",
      title,
      remediation,
      detail,
      occurrences,
      evidenceIds: rows.map((e) => e.id),
      firstObservedAt: first.timestamp,
      lastObservedAt: rows[rows.length - 1].timestamp,
    });
  }
  const requests = new Map<string, TraceEvent>(),
    ends = new Map<string, TraceEvent>();
  const renders = new Map<string, TraceEvent[]>(),
    queries = new Map<string, TraceEvent[]>(),
    reads = new Map<string, Read[]>();
  const completed = new Map<string, TraceSnapshot["operations"][number]>();
  for (const op of snapshot?.operations ?? []) {
    if (op.status !== "running" && op.status !== "incomplete")
      completed.set(op.eventIds[op.eventIds.length - 1], op);
  }
  const roots = new Set<string>();
  const seen = new Set<string>();
  let page = 0;
  for (const e of events) {
    if (e.type === "PERFORMANCE_WARNING" || seen.has(e.id)) continue;
    seen.add(e.id);
    const m = e.metadata;
    if (e.type === "APP_START") page++;
    if (e.type === "USER_INTERACTION" && e.traceId)
      roots.add(JSON.stringify([e.traceId, e.id]));
    const op = completed.get(e.id);
    const ms = op?.durationMs ?? duration(e);
    if (e.type === "NETWORK_REQUEST") requests.set(e.id, e);
    if (e.type === "NETWORK_RESPONSE" || e.type === "NETWORK_ERROR") {
      if (e.parentId && !m?.server) ends.set(e.parentId, e);
      if (cancelled(e) || m?.mocked || op?.status === "cancelled") continue;
      if (failedRequest(e) || op?.status === "failure")
        report(
          "failed-request",
          [e],
          typeof m?.status === "number" && m.status >= 400
            ? "HTTP " + m.status + " returned."
            : "The network operation failed.",
        );
      if (ms !== undefined && ms >= slowRequest)
        report("slow-request", [e], "Request took " + Math.round(ms) + " ms.");
    }
    if (e.type === "DATABASE_QUERY") {
      if (ms !== undefined && ms >= slowQuery)
        report("slow-query", [e], "Query took " + Math.round(ms) + " ms.");
      if (e.traceId && e.parentId && !exclude(e))
        add(queries, JSON.stringify([producer(e), e.traceId, e.parentId]), e);
    }
    if (e.type === "COMPONENT_RENDER" || e.type === "COMPONENT_MOUNT") {
      if (ms !== undefined && ms >= longRender && !m?.elapsedUntilCommit)
        report(
          "long-render",
          [e],
          "Render took " + Math.round(ms * 100) / 100 + " ms.",
        );
      const instance = m?.instanceId ?? e.source;
      if (
        e.type === "COMPONENT_RENDER" &&
        m?.phase !== "mount" &&
        !m?.mount &&
        typeof instance === "string" &&
        instance
      )
        add(
          renders,
          JSON.stringify([page, producer(e), e.traceId, instance]),
          e,
        );
    }
  }
  for (const list of renders.values()) {
    if (list.length < burst) continue;
    list.sort(order);
    let left = 0,
      first = 0,
      count = 0;
    for (let i = 0; i < list.length; i++) {
      while (list[i].timestamp - list[left].timestamp >= 1000) left++;
      if (i - left + 1 > count) {
        first = left;
        count = i - left + 1;
      }
    }
    if (count >= burst)
      report(
        "frequent-render",
        list.slice(first, first + count),
        count + " commits within one second.",
        count,
        !list[first].metadata?.instanceId,
      );
  }
  for (const start of requests.values()) {
    const key = endpoint(start);
    if (!key || start.metadata?.background || start.metadata?.server) continue;
    if (
      start.traceId &&
      (!start.parentId ||
        !roots.has(JSON.stringify([start.traceId, start.parentId])))
    )
      continue;
    const end = ends.get(start.id);
    if (
      end &&
      (end.traceId !== start.traceId ||
        producer(end) !== producer(start) ||
        exclude(end) ||
        end.timestamp < start.timestamp)
    )
      continue;
    add(
      reads,
      JSON.stringify([producer(start), start.traceId, start.parentId]),
      { key, start, end },
    );
  }
  for (const list of reads.values()) {
    if (list.length < 2 || snapshot?.gaps.some((g) => g !== "missing-finish"))
      continue;
    list.sort((a, b) => order(a.start, b.start));
    const recent = new Map<string, Read>();
    let chain: Read[] = [];
    const finish = () => {
      if (chain.length < 3) return;
      const elapsed =
        chain[chain.length - 1].end!.timestamp - chain[0].start.timestamp;
      if (elapsed >= positive(options.sequentialMs, 1000))
        report(
          "sequential-requests",
          chain.flatMap((r) => [r.start, r.end!]),
          chain.length +
            " distinct reads ran in sequence over " +
            Math.round(elapsed) +
            " ms.",
          chain.length,
          true,
        );
    };
    const keys = new Set<string>();
    for (const read of list) {
      const { start, end, key } = read;
      const previous = recent.get(key);
      if (
        previous &&
        start.timestamp - previous.start.timestamp < duplicateWindow &&
        (!previous.end || previous.end.timestamp > start.timestamp)
      )
        report(
          "duplicate-get",
          [previous.start, start],
          "Two matching GET requests started within " +
            duplicateWindow +
            " ms.",
          2,
          true,
        );
      recent.set(key, read);
      const last = chain.at(-1)?.end;
      const eligible =
        start.traceId &&
        start.parentId &&
        roots.has(JSON.stringify([start.traceId, start.parentId])) &&
        end &&
        typeof end.metadata?.status === "number" &&
        end.metadata.status >= 200 &&
        end.metadata.status < 300 &&
        end.timestamp > start.timestamp;
      if (
        !eligible ||
        keys.has(key) ||
        (last &&
          (start.timestamp < last.timestamp ||
            start.timestamp - last.timestamp > 100))
      ) {
        finish();
        chain = [];
        keys.clear();
      }
      if (eligible) {
        chain.push(read);
        keys.add(key);
      }
    }
    finish();
  }
  for (const list of queries.values()) {
    if (list.length < 4 || snapshot?.gaps.some((g) => g !== "missing-finish"))
      continue;
    list.sort(order);
    const parent = requests.get(list[0].parentId!);
    if (
      !parent ||
      parent.traceId !== list[0].traceId ||
      exclude(parent) ||
      parent.metadata?.server
    )
      continue;
    let seed: TraceEvent | undefined;
    const lookups = new Map<string, TraceEvent[]>();
    const check = () => {
      if (!seed) return;
      for (const group of lookups.values()) {
        if (group.length < 3 || group.length > Number(seed.metadata?.rowCount))
          continue;
        report(
          "n-plus-one",
          [seed, ...group],
          "A list read was followed by " +
            group.length +
            " matching single-record lookups.",
          group.length,
          true,
        );
      }
    };
    for (const query of list) {
      const m = query.metadata;
      if (m?.listRead === true) {
        check();
        lookups.clear();
        seed =
          typeof m.rowCount === "number" &&
          Number.isSafeInteger(m.rowCount) &&
          m.rowCount >= 3
            ? query
            : undefined;
      } else if (
        seed &&
        typeof m?.lookupId === "string" &&
        /^lookup-[0-9]+$/.test(m.lookupId) &&
        duration(query) !== undefined &&
        query.timestamp - (duration(query) ?? 0) >= seed.timestamp
      )
        add(lookups, m.lookupId, query);
    }
    check();
  }
  return results.sort(
    (a, b) =>
      b.lastObservedAt - a.lastObservedAt ||
      a.ruleId.localeCompare(b.ruleId) ||
      a.evidenceIds[0].localeCompare(b.evidenceIds[0]),
  );
}
