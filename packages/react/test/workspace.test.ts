import { expect, it, vi } from "vitest";
import { EventStore } from "../../core/src/EventStore";
import { advance, bounds, defaults, preferences } from "../src/workspace";
import { searchGroups, timeline } from "../src/timeline";

it("only reads new pages and reconciles evictions, long pauses and clear", () => {
  const store = new EventStore(600);
  const read = vi.spyOn(store, "readPage");
  const add = (id: number) =>
    store.add({ id: String(id), timestamp: id, type: "APP_START" });
  for (let i = 0; i < 700; i++) add(i);
  let snapshot = advance(store, { events: [] });
  expect(read).toHaveBeenCalledTimes(2);
  expect(snapshot.events[0].id).toBe("100");
  expect(advance(store, snapshot)).toBe(snapshot);
  add(700);
  const next = advance(store, snapshot);
  expect(read).toHaveBeenLastCalledWith(snapshot.cursor, 512);
  expect(next.events.map((e) => e.id)).toEqual(store.getAll().map((e) => e.id));
  expect(snapshot.events[0].id).toBe("100");
  for (let i = 701; i < 1500; i++) add(i);
  snapshot = advance(store, next);
  expect(snapshot.events).toEqual(store.getAll());
  store.clear();
  expect(advance(store, snapshot).events).toEqual([]);
  add(42);
  expect(advance(store, snapshot).events.map((e) => e.id)).toEqual(["42"]);
});
it("accepts legacy layouts and clamps stale sizes and positions", () => {
  expect(preferences({})).toEqual(defaults);
  expect(
    preferences({
      theme: "broken",
      dock: "broken",
      width: NaN,
      split: 999,
    } as never),
  ).toEqual({ ...defaults, split: 65 });
  const screen = { width: 320, height: 420 };
  for (const dock of ["left", "right", "bottom", "float"] as const) {
    expect(
      bounds(
        { ...defaults, dock, expanded: false, panel: { x: 2000, y: -35 } },
        screen,
      ),
    ).toEqual({ width: 304, height: 404, x: 8, y: 8 });
  }
});
it("joins HTTP predicates by parent and supports exact IDs, types and partial trace IDs", () => {
  const base = { timestamp: 1, traceId: "trace_abc" };
  const [group] = timeline([
    {
      ...base,
      type: "NETWORK_REQUEST",
      id: "a",
      metadata: { method: "GET", url: "/one" },
    },
    {
      ...base,
      type: "NETWORK_REQUEST",
      id: "b",
      metadata: { method: "POST", url: "/two" },
    },
    {
      ...base,
      type: "NETWORK_RESPONSE",
      id: "c",
      parentId: "b",
      metadata: { status: 403 },
    },
    {
      ...base,
      type: "NETWORK_RESPONSE",
      id: "d",
      parentId: "a",
      metadata: { status: 200 },
    },
  ]);
  for (const term of [
    "method:get status:403",
    "id:abc",
    "trace:z",
    "type:state_change",
    "status:5xx",
  ])
    expect(searchGroups(term)(group)).toBe(false);
  for (const term of [
    "method:post status:4xx",
    "id:b trace:ABC",
    "type:network_request /two",
    "status:200 method:GET",
  ])
    expect(searchGroups(term)(group)).toBe(true);
});
