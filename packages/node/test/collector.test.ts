import { it, expect, afterEach, vi, describe } from "vitest";
import { mkdtempSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  startCollector,
  localCall,
  type LocalMessage,
  collectorBridge,
  createNodeProducer,
} from "../src";
import type { TraceEvent } from "@traceora/core";

const stops: (() => Promise<void>)[] = [];
async function setup(options?: Parameters<typeof startCollector>[1]) {
  const project = mkdtempSync(join(tmpdir(), "traceora-test-"));
  const collector = await startCollector(project, options);
  stops.push(async () => {
    await collector.close();
    rmdirSync(project);
  });
  const call = (message: Omit<LocalMessage, "version">) =>
    localCall(project, { version: 1, ...message });
  async function pair() {
    const { session, generation, token } = await call({
      op: "pair",
      token: collector.issueCode(),
    });
    return { session, generation, token };
  }
  return { ...collector, project, call, pair };
}
afterEach(async () => {
  vi.restoreAllMocks();
  for (const stop of stops.splice(0)) await stop();
});
const req: TraceEvent = {
  id: "request",
  type: "NETWORK_REQUEST",
  traceId: "trace",
  timestamp: 1,
  metadata: {
    method: "POST",
    password: "unsafe",
    headers: { cookie: "unsafe" },
  },
};
const db: TraceEvent = {
  ...req,
  id: "query",
  type: "DATABASE_QUERY",
  parentId: req.id,
  source: "unsafe",
};
describe.skipIf(process.platform === "win32")("project-local transport", () => {
  it("requires explicit, current single-use codes and rejects foreign access", async () => {
    const a = await setup(),
      b = await setup();
    expect((await a.call({ op: "node" })).status).toBe("denied");
    await expect(startCollector(a.project)).rejects.toThrow();
    const expired = a.issueCode();
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 121000);
    expect((await a.call({ op: "pair", token: expired })).status).toBe(
      "denied",
    );
    clock.mockRestore();
    const token = a.issueCode();
    expect((await b.call({ op: "pair", token })).status).toBe("denied");
    const paired = await a.call({ op: "pair", token });
    expect(paired.capabilities).toContain("batch");
    expect((await a.call({ op: "pair", token })).status).toBe("denied");
    expect(
      (await a.call({ op: "read", token: paired.token })).events,
    ).toBeUndefined();
    expect(
      (await b.call({ op: "read", token: a.reader })).events,
    ).toBeUndefined();
    expect(
      (await a.call({ op: "status", version: 2 } as unknown as LocalMessage))
        .status,
    ).toBe("denied");
  });
  it("checks parent ownership, deduplicates retries and rejects cleared generations", async () => {
    const c = await setup(),
      browser = await c.pair();
    const { token, session, generation } = await c.call({ op: "node" });
    const node = { token, session, generation };
    const batch = { op: "batch" as const, sequence: 1, events: [db], ...node };
    expect((await c.call(batch)).status).toBe("retry");
    expect((await c.call({ ...node, op: "clear" })).status).toBe("denied");
    expect(
      (
        await c.call({
          ...browser,
          op: "batch",
          events: [req, db],
          sequence: 1,
        })
      ).ack,
    ).toBe(2);
    expect((await c.call(batch)).ack).toBe(1);
    expect((await c.call(batch)).ack).toBe(1);
    expect(
      (
        await c.call({
          ...batch,
          sequence: 2,
          events: [{ ...db, id: "wrong", traceId: "foreign" }],
        })
      ).status,
    ).toBe("retry");
    const result = await c.read();
    expect(result.events).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain("unsafe");
    const cleared = await c.call({ ...browser, op: "clear" });
    expect(cleared.generation).toBe(generation! + 1);
    expect((await c.call(batch)).status).toBe("stale");
    expect((await c.call({ ...batch, ...browser })).status).toBe("stale");
    expect((await c.read()).events).toEqual([]);
    c.revoke();
    expect(
      (
        await c.call({
          ...browser,
          op: "status",
          generation: cleared.generation,
        })
      ).status,
    ).toBe("stale");
  });
  it("tracks lost sequences, eviction and time expiry with no partial malformed batches", async () => {
    const c = await setup({ maxEvents: 2, ttlMs: 2000 }),
      browser = await c.pair();
    const batch = { ...browser, op: "batch" as const, sequence: 3 };
    expect(
      (await c.call({ ...batch, events: [req, { ...req, id: "bad id" }] }))
        .status,
    ).toBe("denied");
    expect((await c.read()).events).toEqual([]);
    await c.call({ ...batch, events: [req, db, { ...db, id: "last" }] });
    const result = await c.read();
    expect(result.events?.map((e) => e.id)).toEqual(["query", "last"]);
    expect(result.dropped).toBe(3);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 3000);
    expect((await c.read()).events).toEqual([]);
  });
  it("enforces byte caps independently", async () => {
    const c = await setup({ maxBytes: 8 });
    await c.call({
      ...(await c.pair()),
      op: "batch",
      sequence: 1,
      events: [req],
    });
    expect(await c.read()).toMatchObject({ events: [], dropped: 1 });
  });
  it("retries when a late server operation arrives before its browser request", async () => {
    const c = await setup(),
      browser = await c.pair();
    const publish = createNodeProducer(c.project)();
    publish(db);
    await new Promise((r) => setTimeout(r, 35));
    expect((await c.read()).events).toEqual([]);
    await c.call({ ...browser, op: "batch", sequence: 1, events: [req] });
    await vi.waitFor(async () =>
      expect((await c.read()).events).toHaveLength(2),
    );
    await c.call({ ...browser, op: "clear" });
    publish({ ...db, id: "late" });
    await new Promise((r) => setTimeout(r, 35));
    expect((await c.read()).events).toEqual([]);
  });
});
it("permits only exact loopback development origins", () => {
  for (const origin of [
    "*",
    "http://localhost:5173/path",
    "https://example.com",
    "http://localhost.example.com",
  ])
    expect(() => collectorBridge(".", origin)).toThrow();
});
