import { observeActions } from "../src/interactions";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventEmitter } from "../src/EventEmitter";
import { EventStore } from "../src/EventStore";
import { requestMocks, setupNetworkInstrumentation } from "../src/network";

describe("Network instrumentation", () => {
  let emitter: EventEmitter;
  let fetchMock: ReturnType<typeof vi.fn>;
  let cleanup: (() => void) | undefined;

  beforeEach(() => {
    emitter = new EventEmitter(new EventStore());
    fetchMock = vi.fn().mockResolvedValue(
      new Response('{"ok":true}', {
        status: 200,
        headers: { "content-length": "11" },
      }),
    );
    vi.stubGlobal("window", {
      fetch: fetchMock,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      location: { origin: "http://localhost:3000" },
    });
  });

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("correlates same-origin requests and omits query strings and bodies by default", async () => {
    cleanup = setupNetworkInstrumentation(emitter);

    await window.fetch("/api/data?session=private", {
      method: "POST",
      body: JSON.stringify({ password: "private" }),
    });

    const events = emitter.getAll();
    expect(events.map((event) => event.type)).toEqual([
      "USER_INTERACTION",
      "NETWORK_REQUEST",
      "NETWORK_RESPONSE",
    ]);
    expect(events[1].metadata).toMatchObject({
      url: "http://localhost:3000/api/data",
      method: "POST",
    });
    expect(events[1].metadata).not.toHaveProperty("replayConfig");
    expect(events[1].traceId).toBe(events[0].traceId);
    expect(events[2].traceId).toBe(events[0].traceId);
    expect(events[2].metadata).toMatchObject({ status: 200, sizeBytes: 11 });

    const requestConfig = fetchMock.mock.calls[0][1] as RequestInit;
    expect(new Headers(requestConfig.headers).has("x-traceora-requestid")).toBe(
      false,
    );
    expect(new Headers(requestConfig.headers).get("x-traceora-traceid")).toBe(
      events[0].traceId,
    );
  });

  it("reuses a valid incoming trace ID without creating a new interaction", async () => {
    cleanup = setupNetworkInstrumentation(emitter);

    await window.fetch("/api/data", {
      headers: { "X-Traceora-TraceId": "trace_existing-1" },
    });

    expect(emitter.getAll().map((event) => event.type)).toEqual([
      "NETWORK_REQUEST",
      "NETWORK_RESPONSE",
    ]);
    expect(
      emitter.getAll().every((event) => event.traceId === "trace_existing-1"),
    ).toBe(true);
  });

  it("only propagates trace IDs to explicitly allowed external origins", async () => {
    cleanup = setupNetworkInstrumentation(emitter, {
      allowedTracingOrigins: ["https://api.example.com"],
    });

    await window.fetch("https://api.example.com/data");
    await window.fetch("https://api.example.com.attacker.invalid/data");

    const firstHeaders = new Headers(fetchMock.mock.calls[0][1]?.headers);
    const secondHeaders = new Headers(fetchMock.mock.calls[1][1]?.headers);
    expect(firstHeaders.get("x-traceora-traceid")).toBeTruthy();
    expect(secondHeaders.has("x-traceora-traceid")).toBe(false);
  });

  it("sanitizes opt-in request bodies before storing them", async () => {
    cleanup = setupNetworkInstrumentation(emitter, {
      captureRequestBodies: true,
    });

    await window.fetch("/api/login", {
      method: "POST",
      body: JSON.stringify({ password: "private", name: "Ari" }),
    });

    const replayConfig = emitter
      .getAll()
      .find((event) => event.type === "NETWORK_REQUEST")?.metadata
      ?.replayConfig as { body: string };
    expect(replayConfig.body).toContain("[REDACTED]");
    expect(replayConfig.body).not.toContain("private");
  });

  it("records failed requests and rethrows the original error", async () => {
    const networkError = new TypeError("offline");
    fetchMock.mockRejectedValueOnce(networkError);
    cleanup = setupNetworkInstrumentation(emitter);

    await expect(window.fetch("/api/data")).rejects.toBe(networkError);
    expect(emitter.getAll().at(-1)).toMatchObject({
      type: "NETWORK_ERROR",
      metadata: { error: "offline" },
    });
  });

  it("restores fetch when the instrumentation disposer runs", async () => {
    cleanup = setupNetworkInstrumentation(emitter);
    const wrappedFetch = window.fetch;

    cleanup?.();
    cleanup = undefined;

    expect(window.fetch).toBe(fetchMock);
    expect(window.fetch).not.toBe(wrappedFetch);
  });

  it("preserves trusted server identity and timestamp, links parallel requests and skips mismatched events", async () => {
    cleanup = setupNetworkInstrumentation(emitter);
    const trace = emitter.startTrace("load");
    fetchMock.mockImplementation(
      async (path: string) =>
        new Response(null, {
          headers: {
            "X-Traceora-Events": JSON.stringify([
              { id: "bad", type: "ERROR", traceId: "wrong", timestamp: 1 },
              {
                id: path.slice(1),
                type: "DATABASE_QUERY",
                traceId: trace.traceId,
                timestamp: 123,
                metadata: { token: "private" },
              },
              {
                id: path.slice(1),
                type: "DATABASE_QUERY",
                traceId: trace.traceId,
                timestamp: 123,
              },
            ]),
          },
        }),
    );
    vi.stubGlobal("fetch", window.fetch);
    await Promise.all([trace.fetch("/one"), trace.fetch("/two")]);
    const events = emitter.getAll();
    expect(events).toHaveLength(7);
    for (const name of ["one", "two"]) {
      const request = events.find(
        (e) =>
          e.type === "NETWORK_REQUEST" &&
          e.metadata?.url === "http://localhost:3000/" + name,
      )!;
      expect(request.parentId).toBe(events[0].id);
      expect(events.find((e) => e.id === name)).toMatchObject({
        timestamp: 123,
        parentId: request.id,
        metadata: { server: true, token: "[REDACTED]" },
      });
      expect(
        events.find(
          (e) => e.type === "NETWORK_RESPONSE" && e.parentId === request.id,
        ),
      ).toBeDefined();
    }
  });
  it("does not attach trace headers to protocol-relative external URLs or no-cors requests", async () => {
    cleanup = setupNetworkInstrumentation(emitter, {
      propagateRequestId: true,
    });
    vi.stubGlobal("fetch", window.fetch);
    const trace = emitter.startTrace("load");
    await trace.fetch("//other.test/data");
    await trace.fetch("/data", { mode: "no-cors" });
    await window.fetch("//other.test/data");
    for (const [, opts] of fetchMock.mock.calls)
      expect(new Headers(opts?.headers).has("x-traceora-traceid")).toBe(false);
  });
  it("pairs sibling requests in reverse completion order and rejects a mismatched echo", async () => {
    cleanup = setupNetworkInstrumentation(emitter, {
      propagateRequestId: true,
    });
    vi.stubGlobal("fetch", window.fetch);
    const trace = emitter.startTrace("load");
    const finish: Array<(echo?: string) => void> = [];
    fetchMock.mockImplementation(
      (url: string, init: RequestInit) =>
        new Promise<Response>((resolve) => {
          const id = new Headers(init.headers).get("x-traceora-requestid")!;
          finish.push((echo = id) =>
            resolve(
              new Response(null, {
                headers: {
                  "X-Traceora-RequestId": echo,
                  "X-Traceora-Events": JSON.stringify([
                    {
                      type: "DATABASE_QUERY",
                      id: url.slice(1),
                      timestamp: 1,
                      traceId: trace.traceId,
                      parentId: echo,
                    },
                  ]),
                },
              }),
            ),
          );
        }),
    );
    const a = trace.fetch("/a"),
      b = trace.fetch("/b"),
      c = trace.fetch("/c");
    const requests = emitter
      .getAll()
      .filter((e) => e.type === "NETWORK_REQUEST");
    finish[2](requests[0].id);
    await c;
    finish[1]();
    await b;
    finish[0]();
    await a;
    expect(
      emitter
        .getAll()
        .filter((e) => e.type === "DATABASE_QUERY")
        .map((e) => [e.id, e.parentId]),
    ).toEqual([
      ["b", requests[1].id],
      ["a", requests[0].id],
    ]);
    expect(
      emitter
        .getAll()
        .filter((e) => e.type === "NETWORK_RESPONSE")
        .map((e) => e.parentId),
    ).toEqual(requests.reverse().map((e) => e.id));
  });

  it("does not repopulate a cleared session with pending work", async () => {
    cleanup = setupNetworkInstrumentation(emitter);
    const pending = window.fetch("/slow");
    emitter.clear();
    expect((await pending).status).toBe(200);
    expect(emitter.getAll()).toEqual([]);
  });

  it("preserves application headers and identifies aborted fetches", async () => {
    cleanup = setupNetworkInstrumentation(emitter, {
      propagateRequestId: true,
    });
    const error = new DOMException("cancelled", "AbortError");
    fetchMock.mockRejectedValueOnce(error);
    await expect(
      window.fetch("/cancel", {
        headers: { "X-Traceora-RequestId": "caller" },
      }),
    ).rejects.toBe(error);
    expect(fetchMock.mock.calls[0][1].headers.get("x-traceora-requestid")).toBe(
      "caller",
    );
    expect(emitter.getAll().at(-1)).toMatchObject({
      type: "NETWORK_ERROR",
      metadata: { aborted: true },
    });
  });

  it("restricts standalone trace handles to same origin", async () => {
    vi.stubGlobal("fetch", fetchMock);
    const trace = emitter.startTrace("load");
    await trace.fetch("//other.test/data");
    await trace.fetch("/local");
    expect(fetchMock.mock.calls[0][1].headers).toBeUndefined();
    expect(fetchMock.mock.calls[1][1].headers.get("x-traceora-traceid")).toBe(
      trace.traceId,
    );
  });

  it("uses background request roots only in automatic mode", async () => {
    cleanup = setupNetworkInstrumentation(emitter);
    const stop = observeActions(emitter);
    try {
      await window.fetch("/poll");
      await window.fetch("/poll");
      const [first, res, second] = emitter.getAll();
      expect(first).toMatchObject({
        type: "NETWORK_REQUEST",
        metadata: { background: true },
      });
      expect(first.parentId).toBeUndefined();
      expect(second.traceId).not.toBe(first.traceId);
      expect(res.parentId).toBe(first.id);
      expect(emitter.getAll()).toHaveLength(4);
    } finally {
      stop();
    }
    await window.fetch("/legacy");
    expect(emitter.getAll()[4].type).toBe("USER_INTERACTION");
  });

  it("assigns matching endpoint tokens without retaining query data or reusing tokens after clear", async () => {
    cleanup = setupNetworkInstrumentation(emitter);
    for (const url of ["/orders", "/orders", "/other", "/orders?q=private"])
      await window.fetch(url);
    const ids = () =>
      emitter
        .getAll()
        .filter((e) => e.type === "NETWORK_REQUEST")
        .map((e) => e.metadata?.endpointId);
    const first = ids();
    expect(first).toEqual([
      "endpoint-1",
      "endpoint-1",
      "endpoint-2",
      undefined,
    ]);
    emitter.clear();
    await window.fetch("/orders");
    expect(ids()[0]).not.toEqual(first[0]);
  });
  it("matches mocks by method, origin and exact path", async () => {
    cleanup = setupNetworkInstrumentation(emitter);
    requestMocks()["GET http://localhost:3000/users"] = {
      status: 503,
      body: { retry: true },
    };
    const result = await window.fetch("/users");
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({ retry: true });
    await window.fetch("/users/2");
    await window.fetch("/users", { method: "POST" });
    await window.fetch("https://other.test/users");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it("respects RequestInit header replacement and disables replay of incomplete requests", async () => {
    cleanup = setupNetworkInstrumentation(emitter, {
      captureRequestBodies: true,
      captureRequestHeaders: true,
    });
    const input = new Request("http://localhost:3000/api?q=private", {
      headers: { "x-old": "private" },
    });
    await window.fetch(input, {
      headers: { authorization: "Bearer private", "x-new": "yes" },
    });
    const headers = new Headers(fetchMock.mock.calls[0][1].headers);
    expect(headers.has("x-old")).toBe(false);
    expect(headers.get("x-new")).toBe("yes");
    expect(JSON.stringify(emitter.getAll())).not.toContain("private");
    expect(emitter.getAll()[1].metadata?.replayConfig).toMatchObject({
      incomplete: true,
    });
  });
});
