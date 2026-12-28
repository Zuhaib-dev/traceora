import type { EventEmitter } from "./EventEmitter";
import type { ObservableStore, StoreTraceOptions } from "./state";
import { projectStore } from "./state";
import type { TraceEvent } from "./types";

// Structural contracts keep optional frameworks out of runtime and declarations.
type Entry = {
  state: { status: string; fetchStatus?: string; isInvalidated?: boolean };
  meta?: Record<string, unknown>;
};
type Notification = {
  type: string;
  query?: Entry;
  mutation?: Entry;
  action?: { type: string; failureCount?: number; manual?: boolean };
};
interface Cache {
  subscribe(listener: (event: Notification) => void): () => void;
}
export interface QueryClientSource {
  getQueryCache(): Cache;
  getMutationCache(): Cache;
}

export const adapterCapabilities = {
  tanstack: [
    "query",
    "mutation",
    "retry",
    "invalidate",
    "optimistic",
    "rollback",
  ],
  zustand: ["subscribe", "projection"],
  redux: ["subscribe", "projection"],
} as const;

const serials = new WeakMap<EventEmitter, number>();
function nextId(emitter: EventEmitter) {
  const n = (serials.get(emitter) ?? 0) + 1;
  serials.set(emitter, n);
  return "cache-" + n;
}

// An explicit handle must still identify an interaction in this session.
export function adapterLink(emitter: EventEmitter, traceId?: string) {
  if (!traceId) return {};
  const parentId = emitter.getInteractionId(traceId);
  return parentId ? { traceId, parentId } : {};
}
type Change = "optimistic" | "rollback" | "commit";
type Context = { traceId: string; change: Change };
const scopes = new WeakMap<EventEmitter, Context>();
/** Scope only the synchronous write, never the pending mutation or unrelated work. */
export function traceStoreWrite<T>(
  emitter: EventEmitter,
  trace: { traceId: string },
  change: Change,
  write: () => T,
): T {
  const previous = scopes.get(emitter);
  scopes.set(emitter, { traceId: trace.traceId, change });
  try {
    return write();
  } finally {
    if (previous) scopes.set(emitter, previous);
    else scopes.delete(emitter);
  }
}

export function instrumentQueryClient(
  client: QueryClientSource,
  emitter: EventEmitter,
) {
  const ids = new WeakMap<Entry, string>();
  let stopped = false;
  function observe(kind: "query" | "mutation", event: Notification) {
    if (
      stopped ||
      !emitter.enabled ||
      !["updated", "added", "removed"].includes(event.type)
    )
      return;
    try {
      const entry = event[kind];
      if (!entry) return;
      const action = event.action;
      const raw = event.type === "updated" ? action?.type : event.type;
      if (
        !raw ||
        ![
          "added",
          "removed",
          "fetch",
          "pending",
          "failed",
          "invalidate",
          "error",
          "success",
          "pause",
          "continue",
          "setState",
        ].includes(raw)
      )
        return;
      const scope =
        kind === "query" && raw === "success" && action?.manual
          ? scopes.get(emitter)
          : undefined;
      // Query entries can be reused by unrelated requests. Never persist their trace context.
      const supplied =
        kind === "mutation" ? entry.meta?.traceoraTraceId : undefined;
      const link = adapterLink(
        emitter,
        scope?.traceId ?? (typeof supplied === "string" ? supplied : undefined),
      );
      let cacheId = ids.get(entry);
      if (!cacheId) {
        cacheId = nextId(emitter);
        ids.set(entry, cacheId);
      }
      const stage =
        scope?.change ??
        (raw === "failed"
          ? "retry"
          : raw === "success" && action?.manual
            ? "write"
            : raw);
      emitter.emit({
        type: "STATE_CHANGE",
        source: "TanStack Query",
        ...link,
        metadata: {
          adapter: "tanstack",
          cacheKind: kind,
          cacheId,
          stage,
          status: entry.state.status,
          fetchStatus: entry.state.fetchStatus,
          invalidated: entry.state.isInvalidated,
          ...(stage === "retry"
            ? { retry: true, attempt: (action?.failureCount ?? 1) + 1 }
            : {}),
        },
      });
    } catch {
      /* A cache subscriber must never interrupt an update. */
    }
  }
  const queries = client
    .getQueryCache()
    .subscribe((event) => observe("query", event));
  let mutations: () => void;
  try {
    mutations = client
      .getMutationCache()
      .subscribe((event) => observe("mutation", event));
  } catch (error) {
    queries();
    throw error;
  }
  return () => {
    if (stopped) return;
    stopped = true;
    try {
      queries();
    } finally {
      mutations();
    }
  };
}

function attach<State>(
  adapter: "zustand" | "redux",
  store: ObservableStore<State>,
  emitter: EventEmitter,
  options: StoreTraceOptions<State>,
) {
  const snapshot = (state: State) => {
    if (!options.select || !emitter.enabled) return;
    try {
      return projectStore(options.select(state), options.redactPaths ?? []);
    } catch {
      return "[Unavailable]";
    }
  };
  let last = store.getState(),
    previous = snapshot(last),
    stopped = false;
  const reset = emitter.subscribeChanges((change) => {
    if (change.type === "clear") previous = undefined;
  });
  function observe() {
    if (stopped) return;
    try {
      const state = store.getState();
      if (Object.is(state, last)) return;
      last = state;
      const before = previous;
      previous = snapshot(state);
      if (!emitter.enabled) return;
      const scope = scopes.get(emitter);
      const metadata: TraceEvent["metadata"] = {
        adapter,
        stage: scope?.change ?? "write",
      };
      if (options.select) {
        metadata.prevState = before;
        metadata.nextState = previous;
      }
      emitter.emit({
        type: "STATE_CHANGE",
        source:
          options.name ?? (adapter === "redux" ? "Redux Toolkit" : "Zustand"),
        ...adapterLink(emitter, scope?.traceId),
        metadata,
      });
    } catch {
      /* Keep host state updates independent from instrumentation. */
    }
  }
  let stop: ReturnType<typeof store.subscribe>;
  try {
    stop = store.subscribe(observe);
  } catch (error) {
    reset();
    throw error;
  }
  return () => {
    if (stopped) return;
    stopped = true;
    reset();
    if (typeof stop === "function") stop();
    else stop.unsubscribe();
  };
}
export function instrumentZustand<State>(
  store: ObservableStore<State>,
  emitter: EventEmitter,
  options: StoreTraceOptions<State> = {},
) {
  return attach("zustand", store, emitter, options);
}
export function instrumentReduxToolkit<State>(
  store: ObservableStore<State>,
  emitter: EventEmitter,
  options: StoreTraceOptions<State> = {},
) {
  return attach("redux", store, emitter, options);
}
