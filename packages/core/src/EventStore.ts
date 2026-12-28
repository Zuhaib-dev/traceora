import type { TraceEvent } from "./types";

export interface EventCursor {
  generation: number;
  offset: number;
}

export interface EventPage {
  events: TraceEvent[];
  next: EventCursor;
  hasMore: boolean;
  /** Events lost since the requested offset in this generation. */
  missed: number;
  /** A clear invalidated this cursor. */
  reset: boolean;
}

export type StoreChange =
  | { type: "clear"; generation: number }
  | { type: "add"; event: TraceEvent; evicted?: TraceEvent };

export class EventStore {
  private slots: TraceEvent[] = [];
  private ids = new Map<string, number>();
  private traces = new Map<string, Set<number>>();
  private roots = new Map<string, Set<number>>();
  private generation = 0;
  private written = 0;
  private listeners = new Set<(change: StoreChange) => void>();

  constructor(private readonly maxEvents = 1000) {
    if (!Number.isSafeInteger(maxEvents) || maxEvents < 1) {
      throw new RangeError("maxEvents must be a positive integer");
    }
  }

  get size() {
    return this.slots.length;
  }
  get dropped() {
    return this.written - this.size;
  }
  get revision() {
    return { generation: this.generation, offset: this.written };
  }

  subscribe(listener: (change: StoreChange) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(change: StoreChange) {
    for (const listener of this.listeners) {
      try {
        listener(change);
      } catch {
        /* observers cannot interrupt the application */
      }
    }
  }

  private index(event: TraceEvent, offset: number, remove: boolean) {
    if (remove) {
      // Legacy callers can add the same ID more than once. Keep the newest.
      if (this.ids.get(event.id) === offset) this.ids.delete(event.id);
    } else this.ids.set(event.id, offset);
    const id = event.traceId;
    if (!id) return;
    const update = (map: Map<string, Set<number>>) => {
      if (remove) {
        const rows = map.get(id);
        rows?.delete(offset);
        if (!rows?.size) map.delete(id);
      } else {
        const rows = map.get(id) ?? new Set<number>();
        rows.add(offset);
        map.set(id, rows);
      }
    };
    update(this.traces);
    if (event.type === "USER_INTERACTION") update(this.roots);
  }

  add(event: TraceEvent) {
    const slot = this.written % this.maxEvents;
    const evicted = this.slots[slot];
    if (evicted) this.index(evicted, this.written - this.maxEvents, true);
    this.slots[slot] = event;
    this.index(event, this.written++, false);
    this.notify({ type: "add", event, evicted });
  }

  private at(offset: number) {
    return this.slots[offset % this.maxEvents];
  }

  getById(id: string) {
    const offset = this.ids.get(id);
    return offset === undefined ? undefined : this.at(offset);
  }

  getTrace(traceId: string) {
    return Array.from(this.traces.get(traceId) ?? [], (offset) =>
      this.at(offset),
    );
  }

  getInteractionId(traceId: string) {
    const offset = this.roots.get(traceId)?.values().next().value;
    return offset === undefined ? undefined : this.at(offset).id;
  }

  readPage(cursor?: EventCursor, limit = 100): EventPage {
    if (!Number.isSafeInteger(limit) || limit < 1)
      throw new RangeError("Invalid page limit");
    if (
      cursor &&
      (!Number.isSafeInteger(cursor.generation) ||
        cursor.generation < 0 ||
        !Number.isSafeInteger(cursor.offset) ||
        cursor.offset < 0 ||
        cursor.generation > this.generation ||
        (cursor.generation === this.generation && cursor.offset > this.written))
    )
      throw new RangeError("Invalid event cursor");
    const reset = !!cursor && cursor.generation !== this.generation;
    const requested = cursor && !reset ? cursor.offset : this.dropped;
    const start = Math.max(requested, this.dropped);
    const end = Math.min(this.written, start + limit);
    const events: TraceEvent[] = [];
    for (let i = start; i < end; i++) events.push(this.at(i));
    return {
      events,
      next: { generation: this.generation, offset: end },
      hasMore: end < this.written,
      missed: start - requested,
      reset,
    };
  }

  getAll(): TraceEvent[] {
    return this.readPage(undefined, this.maxEvents).events;
  }

  clear() {
    this.slots = [];
    this.ids.clear();
    this.traces.clear();
    this.roots.clear();
    this.written = 0;
    this.notify({ type: "clear", generation: ++this.generation });
  }
}
