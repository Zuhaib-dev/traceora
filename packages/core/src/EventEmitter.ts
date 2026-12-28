import { claimExplicit } from "./interactions";
import { eventId, traceIdForRoot } from "./identity";
import { TraceEvent } from "./types";
import { EventStore, type EventCursor, type StoreChange } from "./EventStore";
import { projectTraceEvent } from "./privacy";

export type TraceHandle = Pick<
  ReturnType<EventEmitter["startTrace"]>,
  "traceId" | "emit"
>;

function sameOrigin(url: string) {
  try {
    return (
      typeof window !== "undefined" &&
      new URL(url, window.location.href || window.location.origin).origin ===
        window.location.origin
    );
  } catch {
    return false;
  }
}

export class EventEmitter {
  private store: EventStore;
  private listeners: Array<(event: TraceEvent) => void> = [];

  constructor(
    store: EventStore,
    public enabled = true,
  ) {
    this.store = store;
  }

  canPropagate?: (url: string) => boolean;

  getInteractionId(traceId: string) {
    return this.store.getInteractionId(traceId);
  }

  getById(id: string) {
    return this.store.getById(id);
  }
  getTrace(traceId: string) {
    return this.store.getTrace(traceId);
  }
  readPage(cursor?: EventCursor, limit?: number) {
    return this.store.readPage(cursor, limit);
  }
  get revision() {
    return this.store.revision;
  }
  get dropped() {
    return this.store.dropped;
  }
  subscribeChanges(listener: (change: StoreChange) => void) {
    return this.store.subscribe(listener);
  }

  getAll() {
    return this.store.getAll();
  }

  clear() {
    this.store.clear();
    for (const listener of this.listeners) {
      try {
        listener({
          id: "__traceora_clear__",
          type: "APP_START",
          timestamp: Date.now(),
          metadata: { cleared: true },
        });
      } catch {
        /* listeners must not interrupt the host application */
      }
    }
  }

  subscribe(listener: (event: TraceEvent) => void) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  emit(event: Omit<TraceEvent, "id" | "timestamp">) {
    return this.record({ ...event, id: eventId(), timestamp: Date.now() });
  }

  record(event: TraceEvent) {
    const fullEvent = projectTraceEvent(event, "live");
    if (!this.enabled) return fullEvent;
    this.store.add(fullEvent);

    // Notify all subscribers (like the Performance Monitor or DevTools overlay)
    for (const listener of this.listeners) {
      try {
        listener(fullEvent);
      } catch {
        /* listeners must not interrupt the host application */
      }
    }

    return fullEvent;
  }

  startTrace(name: string, metadata?: Record<string, unknown>) {
    const traceId = traceIdForRoot();
    const id = eventId();
    claimExplicit(this, { traceId, id });

    const root = this.record({
      id,
      timestamp: Date.now(),
      type: "USER_INTERACTION",
      source: name,
      traceId,
      metadata,
    });

    return {
      traceId,
      emit: (event: Omit<TraceEvent, "id" | "timestamp" | "traceId">) => {
        return this.emit({ parentId: root.id, ...event, traceId });
      },
      fetch: (input: RequestInfo | URL, init: RequestInit = {}) => {
        if (
          !this.enabled ||
          (init.mode ?? (input instanceof Request ? input.mode : undefined)) ===
            "no-cors"
        )
          return fetch(input, init);
        const url = input instanceof Request ? input.url : String(input);
        if (!(this.canPropagate ?? sameOrigin)(url)) return fetch(input, init);
        const headers = new Headers(
          init.headers ??
            (input instanceof Request ? input.headers : undefined),
        );
        headers.set("X-Traceora-TraceId", traceId);
        return fetch(input, { ...init, headers });
      },
    };
  }
}
