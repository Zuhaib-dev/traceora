import { it, expect, vi, afterEach } from "vitest";
import {
  EventEmitter,
  EventStore,
  setupNetworkInstrumentation,
  requestMocks,
  createDiagnosticReport,
  responsePreview,
  isLiveRequest,
} from "../src";
const origin = "http://localhost";
function setup(response: Response, captureResponseBodies = true) {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("window", { fetch, location: { origin } });
  const emitter = new EventEmitter(new EventStore());
  setupNetworkInstrumentation(emitter, { captureResponseBodies });
  return { fetch, emitter };
}
afterEach(() => {
  vi.unstubAllGlobals();
});
it("reads a bounded sanitized clone without serializing the preview or a replay capability", async () => {
  const body = JSON.stringify({ token: "private", page: "sample" });
  const response = new Response(body, {
    headers: {
      "content-type": "application/json",
      "content-length": String(body.length),
    },
  });
  const { emitter } = setup(response);
  expect(await (await window.fetch("/")).text()).toBe(body);
  const [, req, res] = emitter.getAll();
  expect(isLiveRequest(req)).toBe(true);
  expect(isLiveRequest({ ...req })).toBe(false);
  const preview = await responsePreview(res);
  expect(preview).toContain("sample");
  expect(preview).not.toContain("private");
  expect(JSON.stringify(emitter.getAll())).not.toContain("sample");
  expect(
    JSON.stringify(createDiagnosticReport(emitter.getAll())),
  ).not.toContain("sample");
});
it.each([
  ["text/plain", "2", false, "/"],
  ["text/event-stream", "2", true, "/"],
  ["application/json", "", true, "/"],
  ["text/plain", "9000", true, "/"],
  ["application/json", "2", true, "https://other.example/"],
] as const)(
  "skips unsupported preview %s %s %s %s",
  async (type, length, enabled, url) => {
    const response = new Response("{}", {
      headers: { "content-type": type, "content-length": length },
    });
    const clone = vi.spyOn(response, "clone");
    const { emitter } = setup(response, enabled);
    await window.fetch(url);
    expect(clone).not.toHaveBeenCalled();
    expect(responsePreview(emitter.getAll()[2])).toBeUndefined();
  },
);
it("honors cancellation and simulates offline without calling the server", async () => {
  const { fetch, emitter } = setup(new Response());
  requestMocks()["GET " + origin + "/"] = {
    status: 503,
    body: null,
    offline: true,
    delayMs: 500,
  };
  const controller = new AbortController();
  const req = window.fetch("/", { signal: controller.signal });
  controller.abort();
  await expect(req).rejects.toMatchObject({ name: "AbortError" });
  expect(emitter.getAll().at(-1)?.metadata).toMatchObject({
    aborted: true,
    mocked: true,
  });
  requestMocks()["GET " + origin + "/"].delayMs = 1;
  await expect(window.fetch("/")).rejects.toThrow("Simulated offline");
  expect(emitter.getAll().at(-1)?.metadata).toMatchObject({
    offline: true,
    mocked: true,
  });
  expect(fetch).not.toHaveBeenCalled();
});
