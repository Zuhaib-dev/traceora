import { afterEach, expect, it, vi } from "vitest";
import { createTraceRuntime, requestMocks } from "../src";

const releases: (() => void)[] = [];
const setup = () => {
  vi.stubGlobal("sessionStorage", undefined);
  const fetch = vi.fn(async () => new Response("ok"));
  const host = Object.assign(new EventTarget(), {
    fetch,
    location: new URL("http://local.test"),
  });
  vi.stubGlobal("window", host);
  return fetch;
};
function connect(runtime: ReturnType<typeof createTraceRuntime>) {
  const release = runtime.connect();
  releases.push(release);
  return release;
}
afterEach(() => {
  for (const stop of releases.splice(0).reverse()) stop();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("leaves SSR, disabled capture and disconnected runtimes inert", () => {
  const active = createTraceRuntime({ enabled: true });
  connect(active);
  expect(active.isActive()).toBe(false);
  const original = setup();
  const disabled = createTraceRuntime();
  connect(disabled);
  expect(window.fetch).toBe(original);
  expect(disabled.emitter.getAll()).toEqual([]);
});
it("shares browser patches and pairs releases through remounts", async () => {
  const original = setup();
  const before = console.warn;
  const runtime = createTraceRuntime({ enabled: true });
  const stop = connect(runtime);
  const wrapped = window.fetch;
  const second = connect(runtime);
  expect(window.fetch).toBe(wrapped);
  stop();
  stop();
  await window.fetch("/users");
  expect(
    runtime.emitter.getAll().filter((e) => e.type === "NETWORK_REQUEST"),
  ).toHaveLength(1);
  second();
  expect(window.fetch).toBe(original);
  expect(console.warn).toBe(before);
  connect(runtime);
  expect(
    runtime.emitter.getAll().filter((e) => e.type === "APP_START"),
  ).toHaveLength(1);
});
it.each([true, false])(
  "hands off ownership without cross-session events or mocks, first out %s",
  async (firstOut) => {
    const original = setup();
    const a = createTraceRuntime({ enabled: true, storageKey: "a" });
    const b = createTraceRuntime({ enabled: true, storageKey: "b" });
    const stopA = connect(a);
    requestMocks()["GET http://local.test/users"] = { status: 403, body: {} };
    const changed = vi.fn();
    const unsubscribe = b.subscribe(changed);
    const stopB = connect(b);
    expect(b.isActive()).toBe(false);
    expect((await window.fetch("/users")).status).toBe(403);
    expect(b.emitter.getAll()).toEqual([]);
    if (firstOut) {
      stopA();
      expect(b.isActive()).toBe(true);
      expect((await window.fetch("/users")).status).toBe(200);
      expect(changed).toHaveBeenCalledTimes(1);
      stopB();
    } else {
      stopB();
      expect(a.isActive()).toBe(true);
      stopA();
      expect(changed).not.toHaveBeenCalled();
    }
    unsubscribe();
    expect(window.fetch).toBe(original);
    expect(window).not.toHaveProperty("__traceora_emitter");
  },
);
it("leaves newer wrappers in place and ignores late responses after teardown", async () => {
  setup();
  const runtime = createTraceRuntime({ enabled: true });
  const stop = connect(runtime);
  const wrapped = window.fetch;
  const pending = wrapped("/users");
  const foreign = vi.fn(wrapped);
  window.fetch = foreign;
  stop();
  const count = runtime.emitter.getAll().length;
  expect((await pending).status).toBe(200);
  await window.fetch("/later");
  expect(window.fetch).toBe(foreign);
  expect(runtime.emitter.getAll()).toHaveLength(count);
});
