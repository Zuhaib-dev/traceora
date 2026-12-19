import { it, expect, vi, afterEach } from "vitest";
import { traceora, emitTraceEvent, getTraceoraContext } from "../src";
import type { Request, Response } from "express";
afterEach(() => {
  vi.unstubAllEnvs();
});
function run(id: string, enabled?: boolean) {
  const headers = new Map<string, string>();
  const res = {
    setHeader: headers.set.bind(headers),
    writeHead: vi.fn().mockReturnValue(123),
  };
  const send = res.writeHead;
  traceora({ enabled })(
    { headers: { "x-traceora-traceid": id } } as unknown as Request,
    res as unknown as Response,
    () => {
      emitTraceEvent({ type: "DATABASE_QUERY", source: "products" });
      expect(res.writeHead(200, { "content-type": "text/plain" })).toBe(123);
      expect(res.writeHead).toBe(send);
      expect(send).toHaveBeenCalledWith(200, { "content-type": "text/plain" });
    },
  );
  expect(getTraceoraContext()).toBeUndefined();
  return headers;
}
it("attaches bounded events at first header commit", () => {
  const headers = run("trace", true);
  expect(JSON.parse(headers.get("X-Traceora-Events")!)).toMatchObject([
    { traceId: "trace", source: "products" },
  ]);
  expect(headers.get("Cache-Control")).toContain("no-store");
});
it("skips disabled or invalid contexts", () => {
  vi.stubEnv("NODE_ENV", "production");
  expect(run("trace").size).toBe(0);
  expect(run("bad id", true).size).toBe(0);
  expect(run("trace", false).size).toBe(0);
});
