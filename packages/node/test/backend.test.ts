import { describe, it, expect, vi } from "vitest";
import {
  asyncLocalStorage,
  emitTraceEvent,
  getTraceoraContext,
  serializeTraceEvents,
  traceoraPrismaExtension,
  traceoraMongoosePlugin,
  TraceoraContext,
} from "../src";
const context = (): TraceoraContext => ({ traceId: "trace", events: [] });
describe("backend instrumentation", () => {
  it("bounds capture, preserves unicode over HTTP and prioritizes recent events", () => {
    emitTraceEvent({ type: "ERROR" });
    expect(getTraceoraContext()).toBeUndefined();
    const state = context();
    asyncLocalStorage.run(state, () => {
      for (let i = 0; i < 105; i++)
        emitTraceEvent({ type: "STATE_CHANGE", source: String(i) });
      emitTraceEvent({
        type: "ERROR",
        source: "café",
        metadata: { token: "private" },
      });
    });
    expect(state.events).toHaveLength(100);
    const header = serializeTraceEvents(state.events, 300);
    expect(Buffer.byteLength(header)).toBeLessThanOrEqual(300);
    expect(header).not.toContain("private");
    expect(
      new Headers({ "x-traceora-events": header }).get("x-traceora-events"),
    ).toBe(header);
    expect(JSON.parse(header).at(-1)).toMatchObject({
      source: "café",
      traceId: "trace",
    });
  });
  it("records Prisma timings and errors without exposing arguments by default", async () => {
    const state = context();
    const run = traceoraPrismaExtension().query.$allModels.$allOperations;
    const args = {
      model: "User",
      operation: "findUnique",
      args: { id: "private" },
    };
    const error = Error("offline");
    await asyncLocalStorage.run(state, async () => {
      expect(await run({ ...args, query: async () => 123 })).toBe(123);
      await expect(
        run({
          ...args,
          query: async () => {
            throw error;
          },
        }),
      ).rejects.toBe(error);
      await traceoraPrismaExtension({
        captureQueryArgs: true,
      }).query.$allModels.$allOperations({
        ...args,
        args: { password: "private" },
        query: async () => null,
      });
    });
    expect(state.events.map((e) => e.type)).toEqual([
      "DATABASE_QUERY",
      "ERROR",
      "DATABASE_QUERY",
    ]);
    expect(JSON.stringify(state.events)).not.toContain("private");
    expect(state.events[2].metadata?.args).toContain("[REDACTED]");
  });
  it("pairs Mongoose hooks per query and forwards control", () => {
    const pre = vi.fn(),
      post = vi.fn(),
      next = vi.fn();
    traceoraMongoosePlugin({ pre, post }, { captureQueryArgs: true });
    const state = context();
    const query = {
      model: { modelName: "Product" },
      getQuery: () => ({ email: "private" }),
    };
    asyncLocalStorage.run(state, () => {
      pre.mock.calls.find(([op]) => op === "find")![1].call(query, next);
      post.mock.calls.find(([op]) => op === "find")![1].call(query, [], next);
    });
    expect(next).toHaveBeenCalledTimes(2);
    expect(state.events[0]).toMatchObject({
      type: "DATABASE_QUERY",
      source: "Mongoose: Product.find",
    });
    expect(state.events[0].metadata?.args).not.toContain("private");
  });
});
