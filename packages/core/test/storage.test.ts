import { it, expect, vi } from "vitest";
import { EventEmitter, EventStore, type TraceEvent } from "../src";
const row = (n: number): TraceEvent => ({
  id: "e" + n,
  traceId: "t" + (n % 4),
  type: n % 3 === 0 ? "USER_INTERACTION" : "STATE_CHANGE",
  timestamp: n,
});

it.each([1, 2, 7, 100])(
  "matches the legacy FIFO through wraparound at capacity %i",
  (capacity) => {
    const store = new EventStore(capacity);
    const ref: TraceEvent[] = [];
    for (let i = 0; i < capacity * 3; i++) {
      const e = row(i);
      store.add(e);
      ref.push(e);
      if (ref.length > capacity) ref.shift();
      expect(store.getAll().map((e) => e.id)).toEqual(ref.map((e) => e.id));
      expect(store.size).toBe(ref.length);
      expect(store.dropped).toBe(i + 1 - ref.length);
      expect(store.getById(e.id)).toEqual(e);
      expect(store.getById(row(i - capacity).id)).toBeUndefined();
      for (const id of ["t0", "t1", "t2", "t3"]) {
        const events = ref.filter((x) => x.traceId === id);
        expect(store.getTrace(id).map((x) => x.id)).toEqual(
          events.map((x) => x.id),
        );
        expect(store.getInteractionId(id)).toBe(
          events.find((e) => e.type === "USER_INTERACTION")?.id,
        );
      }
    }
  },
);
it("tracks missed rows and resets stale cursors after clear", () => {
  const e = new EventEmitter(new EventStore(3));
  const changes = vi.fn();
  const stop = e.subscribeChanges(changes);
  const cursor = e.revision;
  for (let i = 0; i < 5; i++) e.record(row(i));
  expect(e.dropped).toBe(2);
  const first = e.readPage(cursor, 2);
  expect(first).toMatchObject({
    events: [{ id: "e2" }, { id: "e3" }],
    missed: 2,
    reset: false,
    hasMore: true,
  });
  expect(changes.mock.calls[4][0]).toMatchObject({
    type: "add",
    evicted: { id: "e1" },
  });
  expect(e.readPage(first.next)).toMatchObject({
    events: [{ id: "e4" }],
    missed: 0,
    hasMore: false,
  });
  e.clear();
  expect(changes.mock.calls.at(-1)?.[0]).toEqual({
    type: "clear",
    generation: 1,
  });
  expect(e.getById("e3")).toBeUndefined();
  expect(e.getTrace("t3")).toEqual([]);
  expect(e.dropped).toBe(0);
  stop();
  e.record(row(9));
  expect(changes).toHaveBeenCalledTimes(6);
  expect(e.readPage(first.next)).toMatchObject({
    events: [{ id: "e9" }],
    reset: true,
    missed: 0,
  });
});
it("keeps the latest duplicate ID and isolates failing observers", () => {
  const store = new EventStore(2);
  store.subscribe(() => {
    throw Error("bad observer");
  });
  store.add(row(1));
  store.add({ ...row(2), id: "e1" });
  store.add(row(3));
  expect(store.getById("e1")?.timestamp).toBe(2);
  store.add(row(4));
  expect(store.getById("e1")).toBeUndefined();
});
it("rejects invalid limits and future cursors", () => {
  const store = new EventStore();
  for (const n of [-1, 0, NaN, 1.5, Infinity])
    expect(() => store.readPage(undefined, n)).toThrow(RangeError);
  expect(() => store.readPage({ generation: 0, offset: 1 })).toThrow(
    RangeError,
  );
  expect(() => store.readPage({ generation: 1, offset: 0 })).toThrow(
    RangeError,
  );
});
