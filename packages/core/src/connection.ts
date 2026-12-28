import { projectTraceEvent } from "./privacy";
import type { TraceEvent } from "./types";

export type CollectorBatch = { sequence: number; events: TraceEvent[] };
export interface CollectorReply {
  version: 1;
  status: "ok" | "denied" | "stale" | "retry";
  session?: string;
  generation?: number;
  ack?: number;
  dropped?: number;
  readers?: number;
  capabilities?: string[];
  token?: string;
}

export function createDeliveryQueue(
  send: (batch: CollectorBatch) => Promise<CollectorReply>,
  update: (reply: CollectorReply | undefined, dropped: number) => void,
  batchSize = 32,
) {
  let rows: { sequence: number; event: TraceEvent; size: number }[] = [];
  let bytes = 0,
    sequence = 0,
    dropped = 0,
    attempt = 0;
  let closed = false,
    busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function remove() {
    const first = rows.shift();
    if (first) bytes -= first.size;
  }
  function schedule(delay: number) {
    if (closed || busy || timer || !rows.length) return;
    timer = setTimeout(() => {
      timer = undefined;
      void flush();
    }, delay);
  }
  async function flush() {
    busy = true;
    const start = rows[0].sequence;
    const batch = rows.slice(
      0,
      Number.isSafeInteger(batchSize)
        ? Math.max(1, Math.min(32, batchSize))
        : 1,
    );
    const gap = batch.findIndex((r, i) => r.sequence !== start + i);
    if (gap >= 0) batch.splice(gap);
    const last = batch[batch.length - 1].sequence;
    let reply: CollectorReply | undefined;
    try {
      reply = await send({
        sequence: batch[0].sequence,
        events: batch.map((row) => row.event),
      });
    } catch {
      /* transient outage */
    }
    if (closed) return;
    busy = false;
    if (reply?.status === "ok" && reply.ack === last) {
      while (rows.length && rows[0].sequence <= last) remove();
      attempt = 0;
    } else if (reply?.status === "denied" || reply?.status === "stale") {
      dropped += rows.length;
      dispose();
    } else if (++attempt >= 6) {
      while (rows.length && rows[0].sequence <= last) {
        remove();
        dropped++;
      }
      attempt = 0;
    }
    update(reply, dropped);
    schedule(attempt ? 100 * 2 ** (attempt - 1) : 0);
  }
  function dispose() {
    closed = true;
    clearTimeout(timer);
    rows = [];
    bytes = 0;
  }
  return {
    skip(count: number) {
      if (!closed && Number.isSafeInteger(count) && count > 0) {
        sequence += count;
        dropped += count;
      }
    },
    push(event: TraceEvent) {
      if (closed) return;
      const safe = projectTraceEvent(event, "collector");
      const size = new TextEncoder().encode(JSON.stringify(safe)).length + 1;
      rows.push({ sequence: ++sequence, event: safe, size });
      bytes += size;
      while (rows.length > 256 || bytes > 512 * 1024) {
        remove();
        dropped++;
      }
      schedule(0);
    },
    dispose,
    get pending() {
      return rows.length;
    },
    get dropped() {
      return dropped;
    },
  };
}
