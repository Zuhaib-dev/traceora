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

it("derives request-scoped lookup shapes without serializing keys, values or model names in findings", async () => {
  const state = { ...context(), requestId: "req" };
  const run = traceoraPrismaExtension().query.$allModels.$allOperations;
  await asyncLocalStorage.run(state, async () => {
    await run({
      model: "PrivateModel",
      operation: "findMany",
      args: {},
      query: async () => [1, 2, 3],
    });
    for (let i = 0; i < 3; i++)
      await run({
        model: "PrivateModel",
        operation: "findUnique",
        args: { where: { privateField: "private-" + i } },
        query: async () => ({}),
      });
  });
  const { analyzeInsights, projectTraceEvent } = await import("@traceora/core");
  const events = JSON.parse(serializeTraceEvents(state.events));
  expect(JSON.stringify(events)).not.toContain("privateField");
  expect(
    events.map((e: { metadata: { lookupId?: string } }) => e.metadata.lookupId),
  ).toEqual([undefined, "lookup-1", "lookup-1", "lookup-1"]);
  const findings = analyzeInsights([
    { id: "req", traceId: "trace", timestamp: 1, type: "NETWORK_REQUEST" },
    ...events,
  ]);
  expect(findings[0]).toMatchObject({
    ruleId: "n-plus-one",
    confidence: "inferred",
  });
  expect(JSON.stringify(findings)).not.toContain("PrivateModel");
  expect(
    analyzeInsights([
      { id: "req", traceId: "trace", timestamp: 1, type: "NETWORK_REQUEST" },
      ...state.events.map((e) => projectTraceEvent(e, "collector")),
    ]),
  ).toEqual(findings);
});
it("separates Mongoose query shapes and tolerates unavailable filters", () => {
  const pre = vi.fn(),
    post = vi.fn();
  traceoraMongoosePlugin({ pre, post });
  const state = context();
  asyncLocalStorage.run(state, () => {
    for (const filter of [
      () => ({ a: 1 }),
      () => ({ b: 2 }),
      () => {
        throw Error("missing");
      },
    ]) {
      const target = { model: { modelName: "Order" }, getQuery: filter };
      pre.mock.calls
        .find(([name]) => name === "findOne")![1]
        .call(target, () => {});
      post.mock.calls
        .find(([name]) => name === "findOne")![1]
        .call(target, {}, () => {});
    }
  });
  expect(state.events.map((e) => e.metadata?.lookupId)).toEqual([
    "lookup-1",
    "lookup-2",
    undefined,
  ]);
});
