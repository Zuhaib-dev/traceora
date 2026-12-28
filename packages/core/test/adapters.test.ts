import { QueryClient } from "@tanstack/query-core";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import { createStore } from "zustand/vanilla";
import { expect, it, vi } from "vitest";
import {
  EventEmitter,
  EventStore,
  instrumentQueryClient,
  instrumentReduxToolkit,
  instrumentZustand,
  traceStoreWrite,
  createDiagnosticReport,
  projectTraceEvent,
} from "../src";

it("observes retries and invalidations without exposing cache keys or values", async () => {
  const client = new QueryClient();
  const emitter = new EventEmitter(new EventStore());
  const stop = instrumentQueryClient(client, emitter);
  const queryKey = ["private-key"];
  const queryFn = vi
    .fn()
    .mockRejectedValueOnce(Error("private-error"))
    .mockResolvedValue("private-data");
  await client.fetchQuery({ queryKey, queryFn, retry: 1, retryDelay: 0 });
  await client.invalidateQueries({ queryKey });
  const events = emitter.getAll();
  expect(events.map((e) => e.metadata?.stage)).toEqual([
    "added",
    "fetch",
    "retry",
    "success",
    "invalidate",
  ]);
  expect(events[2].metadata).toMatchObject({ attempt: 2, retry: true });
  expect(new Set(events.map((e) => e.metadata?.cacheId)).size).toBe(1);
  expect(JSON.stringify(events)).not.toContain("private");
  expect(createDiagnosticReport(events).events.at(-1)?.metadata).toMatchObject({
    adapter: "tanstack",
    invalidated: true,
  });
  stop();
  stop();
  client.clear();
  expect(emitter.getAll()).toHaveLength(events.length);
});

it("keeps mutations, explicit optimistic writes, requests and rollback in the supplied trace only", async () => {
  const client = new QueryClient();
  const emitter = new EventEmitter(new EventStore());
  const stop = instrumentQueryClient(client, emitter);
  const trace = emitter.startTrace("checkout");
  const key = ["private-cart"];
  const mutation = client.getMutationCache().build(client, {
    meta: { traceoraTraceId: trace.traceId },
    mutationFn: async (value: string) => {
      trace.emit({ type: "NETWORK_REQUEST" });
      throw Error(value);
    },
    onMutate: () => {
      traceStoreWrite(emitter, trace, "optimistic", () =>
        client.setQueryData(key, 1),
      );
    },
    onError: () => {
      traceStoreWrite(emitter, trace, "rollback", () =>
        client.setQueryData(key, 0),
      );
    },
  });
  await expect(mutation.execute("private-input")).rejects.toThrow();
  const events = emitter.getTrace(trace.traceId);
  expect(events.map((e) => e.metadata?.stage)).toEqual(
    expect.arrayContaining(["optimistic", "pending", "rollback", "error"]),
  );
  expect(events.some((e) => e.type === "NETWORK_REQUEST")).toBe(true);
  for (const event of events.slice(1))
    expect(event.parentId).toBe(events[0].id);
  client.setQueryData(key, 3);
  expect(emitter.getAll().at(-1)?.traceId).toBeUndefined();
  expect(JSON.stringify(emitter.getAll())).not.toContain("private");
  emitter.clear();
  traceStoreWrite(emitter, trace, "commit", () => client.setQueryData(key, 2));
  expect(emitter.getAll()[0].traceId).toBeUndefined();
  stop();
  client.clear();
});

it("subscribes to Zustand and Toolkit with opt-in snapshots, redaction and safe teardown", () => {
  const initialState = { count: 0, note: "private", user: "private" };
  const slice = createSlice({
    name: "cart",
    initialState,
    reducers: {
      add(s) {
        s.count++;
      },
    },
  });
  const redux = configureStore({ reducer: slice.reducer });
  const zustand = createStore(() => initialState);
  const emitter = new EventEmitter(new EventStore());
  const stop = instrumentReduxToolkit(redux, emitter);
  const dispose = instrumentZustand(zustand, emitter, {
    select: (s) => ({ count: s.count, note: s.note }),
    redactPaths: ["note"],
  });
  const trace = emitter.startTrace("save");
  traceStoreWrite(emitter, trace, "optimistic", () =>
    redux.dispatch(slice.actions.add()),
  );
  zustand.setState({ count: 1 });
  const [, r, z] = emitter.getAll();
  expect(r.metadata).toEqual({ adapter: "redux", stage: "optimistic" });
  expect(r.traceId).toBe(trace.traceId);
  expect(z.traceId).toBeUndefined();
  expect(z.metadata).toMatchObject({
    prevState: { count: 0 },
    nextState: { count: 1, note: "[REDACTED]" },
  });
  expect(JSON.stringify(emitter.getAll())).not.toContain("private");
  expect(projectTraceEvent(z, "collector").metadata).toEqual({
    adapter: "zustand",
    stage: "write",
  });
  stop();
  dispose();
  stop();
  dispose();
  redux.dispatch(slice.actions.add());
  zustand.setState({ count: 2 });
  expect(emitter.getAll()).toHaveLength(3);
});
