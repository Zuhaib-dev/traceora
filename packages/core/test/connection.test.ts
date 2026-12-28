import { it, expect, afterEach, vi } from "vitest";
import {
  createDeliveryQueue,
  type CollectorBatch,
  type TraceEvent,
} from "../src";
afterEach(() => {
  vi.useRealTimers();
});
const row: TraceEvent = {
  type: "ERROR",
  id: "a",
  source: "private",
  timestamp: 1,
  metadata: { password: "private" },
};
it("bounds the offline queue and retries sanitized batches with the same sequence", async () => {
  vi.useFakeTimers();
  const seen: CollectorBatch[] = [];
  const queue = createDeliveryQueue(
    async (batch) => {
      seen.push(batch);
      if (seen.length === 1) throw Error("offline");
      return {
        version: 1,
        status: "ok",
        ack: batch.sequence + batch.events.length - 1,
      };
    },
    () => {},
  );
  for (let i = 0; i < 300; i++) queue.push({ ...row, id: String(i) });
  expect(queue.pending).toBe(256);
  expect(queue.dropped).toBe(44);
  await vi.runAllTimersAsync();
  expect(seen[0]).toEqual(seen[1]);
  expect(seen[0].sequence).toBe(45);
  expect(JSON.stringify(seen)).not.toContain("private");
  expect(queue.pending).toBe(0);
});
it("limits retries and drops unacknowledged events on revocation", async () => {
  vi.useFakeTimers();
  const send = vi.fn(async () => ({
    status: "retry" as const,
    version: 1 as const,
  }));
  const queue = createDeliveryQueue(send, () => {});
  queue.push(row);
  await vi.runAllTimersAsync();
  expect(send).toHaveBeenCalledTimes(6);
  expect(queue.dropped).toBe(1);
  const denied = createDeliveryQueue(
    async () => ({ version: 1, status: "stale" }),
    () => {},
  );
  denied.push(row);
  await vi.runAllTimersAsync();
  denied.push(row);
  expect(denied.pending).toBe(0);
  expect(denied.dropped).toBe(1);
});
