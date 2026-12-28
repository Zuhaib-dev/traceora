import { it, expect, afterEach, vi } from "vitest";
import { EventEmitter, EventStore, setupRouterInstrumentation } from "../src";
import { observeActions } from "../src/interactions";

afterEach(() => {
  vi.unstubAllGlobals();
});
function setup(auto = true) {
  const location = new URL("https://local.test/");
  const update = (_data: unknown, _title: string, url: string) => {
    location.href = new URL(url, location).href;
  };
  const history = { pushState: update, replaceState: update };
  const host = Object.assign(new EventTarget(), { location, history });
  vi.stubGlobal("window", host);
  vi.stubGlobal("history", history);
  const emitter = new EventEmitter(new EventStore());
  const stop = auto ? observeActions(emitter) : undefined;
  const dispose = setupRouterInstrumentation(emitter)!;
  return {
    location,
    emitter,
    update,
    release: () => {
      dispose();
      stop?.();
    },
  };
}
it("groups standalone navigations and skips duplicates without recording addresses or state", () => {
  const { location, emitter, release, update } = setup();
  history.pushState({ private: "customer" }, "", "/customer?key=secret");
  history.replaceState(null, "", "?key=changed");
  history.replaceState(null, "", "?key=changed");
  location.hash = "personal";
  window.dispatchEvent(new Event("popstate"));
  window.dispatchEvent(new Event("hashchange"));
  location.hash = "other";
  window.dispatchEvent(new Event("hashchange"));
  const rows = emitter.getAll();
  expect(rows).toHaveLength(8);
  expect(
    rows
      .filter((e) => e.type === "ROUTE_CHANGE")
      .map((e) => e.metadata?.navigationType),
  ).toEqual(["push", "replace", "popstate", "hashchange"]);
  for (let i = 0; i < 8; i += 2) {
    expect(rows[i].source).toBe("Navigate");
    expect(rows[i + 1]).toMatchObject({
      parentId: rows[i].id,
      traceId: rows[i].traceId,
    });
  }
  expect(JSON.stringify(rows)).not.toMatch(
    /customer|secret|changed|personal|other/,
  );
  const retained = history.pushState;
  release();
  expect(history.pushState).toBe(update);
  retained(null, "", "/new");
  window.dispatchEvent(new Event("popstate"));
  expect(emitter.getAll()).toHaveLength(8);
});
it("preserves legacy pathname-only behavior and host navigation exceptions", () => {
  const { emitter, release } = setup(false);
  history.pushState(null, "", "/products?value=1");
  history.pushState(null, "", "?value=2");
  expect(() => history.pushState(null, "", "https://[")).toThrow();
  expect(emitter.getAll()).toMatchObject([
    { type: "ROUTE_CHANGE", metadata: { from: "/", to: "/products" } },
  ]);
  release();
});
