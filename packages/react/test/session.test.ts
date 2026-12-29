import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createSession } from "../src/session";
import { timeline } from "../src/timeline";
const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => data.get(key),
    setItem: (key: string, v: string) => data.set(key, v),
    removeItem: (key: string) => data.delete(key),
  });
  vi.stubGlobal("window", new EventTarget());
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it("keeps at most 200 recent summaries without raw state, headers or error details", () => {
  const session = createSession(true, 500, {});
  const stop = session.connect();
  for (let i = 0; i < 225; i++)
    session.emitter.emit({
      type: "STATE_CHANGE",
      source: String(i),
      metadata: {
        from: "sensitive",
        message: "sensitive",
        prevState: { name: "sensitive" },
        requestHeaders: { key: "sensitive" },
      },
    });
  window.dispatchEvent(new Event("pagehide"));
  expect([...data.values()].join("")).not.toContain("sensitive");
  const next = createSession(true, 500, {});
  expect(next.emitter.getAll()).toHaveLength(200);
  expect(next.emitter.getAll()[0].source).toBe("25");
  expect(createSession(true, 10, {}).emitter.getAll()).toHaveLength(10);
  expect(
    createSession(true, 500, { storageKey: "other" }).emitter.getAll(),
  ).toHaveLength(0);
  expect(
    createSession(true, 500, { persistHistory: false }).emitter.getAll(),
  ).toHaveLength(0);
  session.emitter.clear();
  expect(data.size).toBe(0);
  stop();
});
it("handles corrupt and unavailable storage and disabled capture", () => {
  data.set("traceora:1:default:history", "broken");
  expect(createSession(true, 10, {}).emitter.getAll()).toEqual([]);
  vi.stubGlobal("sessionStorage", {
    getItem() {
      throw Error("blocked");
    },
    setItem() {
      throw Error("quota");
    },
  });
  const s = createSession(true, 10, {});
  const stop = s.connect();
  s.emitter.emit({ type: "APP_START" });
  expect(stop).not.toThrow();
  const disabled = createSession(false, 10, {});
  disabled.emitter.startTrace("ignored").emit({ type: "ERROR" });
  expect(disabled.emitter.getAll()).toHaveLength(0);
});
it("keeps a parallel trace together and surfaces a failed response", () => {
  const { emitter } = createSession(true, 20, {});
  const trace = emitter.startTrace("Checkout");
  trace.emit({
    type: "NETWORK_REQUEST",
    metadata: { url: "/api", method: "GET" },
  });
  trace.emit({ type: "NETWORK_RESPONSE", metadata: { status: 500 } });
  trace.emit({ type: "STATE_CHANGE" });
  const list = timeline(emitter.getAll());
  expect(list).toHaveLength(1);
  expect(list[0]).toMatchObject({
    title: "Checkout",
    status: 500,
    kind: "Errors",
  });
  expect([...list[0].categories]).toEqual(
    expect.arrayContaining(["Errors", "Network", "State"]),
  );
});

it("migrates only the newest 200 summaries from oversized legacy history", () => {
  const key = "traceora:1:default:history";
  data.set(
    key,
    JSON.stringify({
      format: "traceora-report",
      version: 1,
      events: Array.from({ length: 275 }, (_, i) => ({
        id: "old" + i,
        type: "NETWORK_REQUEST",
        timestamp: i,
        metadata: {
          method: "POST",
          url: "/private",
          replayConfig: { body: "private" },
        },
      })),
    }),
  );
  const session = createSession(true, 1000, {});
  const stop = session.connect();
  const rows = session.emitter.getAll();
  expect(rows).toHaveLength(200);
  expect(rows[0].id).toBe("old75");
  stop();
  expect(data.get(key)).not.toContain("private");
  expect(JSON.parse(data.get(key)!).eventCount).toBe(200);
});
