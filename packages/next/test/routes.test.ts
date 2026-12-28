import { afterEach, expect, it, vi } from "vitest";
import { withTraceora, emitTraceEvent, traceAction } from "../src";
const request = (id: string) =>
  new Request("https://local.test/", {
    headers: { "X-Traceora-TraceId": id, origin: "https://local.test" },
  });
afterEach(() => {
  vi.unstubAllEnvs();
});
it("preserves response identity and isolates concurrent routes", async () => {
  const route = withTraceora(
    async (_req: Request, index: number) => {
      await Promise.resolve();
      emitTraceEvent({ type: "STATE_CHANGE", source: String(index) });
      return Response.json(index);
    },
    { enabled: true },
  );
  await Promise.all(
    Array.from({ length: 20 }, async (_, i) => {
      const res = await route(request("trace_" + i), i);
      expect(JSON.parse(res.headers.get("x-traceora-events")!)).toMatchObject([
        { traceId: "trace_" + i, source: String(i) },
      ]);
      expect(res.headers.get("cache-control")).toContain("no-store");
      expect(await res.json()).toBe(i);
    }),
  );
  const redirect = Response.redirect("https://local.test/");
  expect(
    await withTraceora(() => redirect, { enabled: true })(request("trace")),
  ).toBe(redirect);
});
it("ignores unwanted origins, malformed IDs and production requests", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const handler = () => {
    emitTraceEvent({ type: "ERROR" });
    return new Response();
  };
  for (const route of [
    withTraceora(handler),
    withTraceora(handler, {
      enabled: true,
      allowedOrigins: ["https://other.test"],
    }),
  ]) {
    expect(
      (await route(request("trace"))).headers.has("x-traceora-events"),
    ).toBe(false);
  }
  expect(
    (
      await withTraceora(handler, { enabled: true })(request("bad id"))
    ).headers.has("x-traceora-events"),
  ).toBe(false);
});
it("reports action results and preserves throws", async () => {
  const onTrace = vi.fn();
  await expect(traceAction("save", async () => 42, onTrace)()).resolves.toBe(
    42,
  );
  expect(onTrace.mock.calls[0][0].at(-1).metadata.status).toBe("success");
  await expect(
    traceAction(
      "save",
      async () => {
        throw Error("failed");
      },
      onTrace,
    )(),
  ).rejects.toThrow("failed");
  expect(onTrace.mock.calls[1][0].at(-1).metadata.status).toBe("error");
});

it("isolates siblings sharing one trace and preserves explicit child parents", async () => {
  let resume!: () => void;
  const pause = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const handler = withTraceora(
    async (req: Request) => {
      if (req.headers.get("x-traceora-requestid") === "a") await pause;
      emitTraceEvent({ type: "DATABASE_QUERY" });
      emitTraceEvent({ type: "STATE_CHANGE", parentId: "nested" });
      return new Response();
    },
    { enabled: true },
  );
  async function send(id: string) {
    const req = request("same");
    req.headers.set("x-traceora-requestid", id);
    const res = await handler(req);
    expect(res.headers.get("x-traceora-requestid")).toBe(id);
    expect(JSON.parse(res.headers.get("x-traceora-events")!)).toMatchObject([
      { parentId: id },
      { parentId: "nested" },
    ]);
  }
  const first = send("a");
  await send("b");
  resume();
  await first;
});
it("keeps header fallback when the optional producer fails and forwards request-scoped events", async () => {
  const send = vi.fn();
  const req = request("trace");
  req.headers.set("x-traceora-requestid", "request");
  for (const producer of [
    () => send,
    () => {
      throw Error("offline");
    },
  ]) {
    const response = await withTraceora(
      () => {
        emitTraceEvent({ type: "DATABASE_QUERY" });
        return new Response("ok");
      },
      { enabled: true, producer },
    )(req);
    expect(await response.text()).toBe("ok");
    expect(
      JSON.parse(response.headers.get("x-traceora-events")!),
    ).toMatchObject([{ parentId: "request" }]);
  }
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0]).toMatchObject({
    parentId: "request",
    traceId: "trace",
  });
});
