import { it, expect, vi, afterEach } from "vitest";
import { EventEmitter, EventStore } from "../src";
import { actionRoot, observeActions } from "../src/interactions";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function setup() {
  vi.useFakeTimers();
  const emitter = new EventEmitter(new EventStore(1));
  class Target {
    constructor(public name: string) {}
    matches(selector: string) {
      return selector.split(",").includes(this.name);
    }
  }
  const listeners = new Map<string, EventListener[]>();
  const host = {
    event: undefined as unknown,
    addEventListener(type: string, listener: EventListener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    removeEventListener(type: string, listener: EventListener) {
      listeners.set(
        type,
        listeners.get(type)!.filter((l) => l !== listener),
      );
    },
  };
  vi.stubGlobal("Element", Target);
  vi.stubGlobal("window", host);
  const stop = observeActions(emitter);
  function dispatch(
    run: () => void,
    name = "button",
    trusted = true,
    stopped = false,
  ) {
    const event = {
      type: "click",
      isTrusted: trusted,
      eventPhase: 1,
      composedPath: () => [new Target(name)],
    } as unknown as Event;
    const previous = host.event;
    host.event = event;
    const [capture, bubble] = listeners.get("click")!;
    capture?.(event);
    run();
    if (!stopped) bubble?.(event);
    host.event = previous;
  }
  return { emitter, dispatch, stop };
}
it("uses one root per dispatch even after eviction and restores nested scope", () => {
  const { emitter, dispatch, stop } = setup();
  dispatch(() => {
    const root = actionRoot(emitter)!;
    expect(root).toBeDefined();
    dispatch(() => expect(actionRoot(emitter)).not.toEqual(root));
    expect(emitter.getById(root.id)).toBeUndefined();
    expect(actionRoot(emitter)).toEqual(root);
  });
  expect(actionRoot(emitter)).toBeUndefined();
  stop();
});
it("gives explicit handles priority and drops cleared or disposed pending work", () => {
  const { emitter, dispatch, stop } = setup();
  dispatch(() => {
    const trace = emitter.startTrace("Checkout");
    expect(actionRoot(emitter)?.traceId).toBe(trace.traceId);
  });
  expect(emitter.revision.offset).toBe(1);
  dispatch(() => emitter.clear());
  dispatch(() => {}, "button", true, true);
  stop();
  dispatch(() => {});
  vi.runAllTimers();
  expect(emitter.getAll()).toEqual([]);
});
it("ignores synthetic clicks, unrelated targets and handlers after dispatch", () => {
  const { emitter, dispatch, stop } = setup();
  dispatch(() => {}, "button", false);
  dispatch(() => {}, "div");
  expect(emitter.getAll()).toEqual([]);
  dispatch(() => {}, "button", true, true);
  expect(actionRoot(emitter)).toBeUndefined();
  vi.runAllTimers();
  expect(emitter.getAll()).toMatchObject([
    { source: "Click button", metadata: { automatic: true } },
  ]);
  stop();
});
