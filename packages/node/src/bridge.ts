import type { IncomingMessage, ServerResponse } from "node:http";
import {
  projectTraceEvent,
  createDeliveryQueue,
  type TraceEvent,
} from "@traceora/core";
import { localCall, readMessage, denied, retry } from "./collector";

export function collectorBridge(project: string, origin: string) {
  const target = new URL(origin);
  if (
    target.origin !== origin ||
    !["http:", "https:"].includes(target.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname)
  )
    throw Error("Expected an exact loopback development origin");
  return async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ) => {
    if (req.url !== "/__traceora/collector") return next();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    function reject() {
      res.statusCode = 403;
      res.end(JSON.stringify(denied));
    }
    if (
      req.method !== "POST" ||
      req.headers.origin !== origin ||
      req.headers.host !== target.host ||
      req.headers["content-type"] !== "application/json" ||
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        req.socket.remoteAddress ?? "",
      )
    )
      return reject();
    try {
      const m = await readMessage(req);
      if (
        m?.version !== 1 ||
        !["pair", "batch", "status", "clear", "revoke"].includes(m.op)
      )
        return reject();
      const result = await localCall(project, m).catch(() => retry);
      res.end(JSON.stringify(result));
    } catch {
      reject();
    }
  };
}

// Resolve a session when the request starts, never when a late callback fires.
// A cleared generation cannot be silently rebound to a fresh grant.
export function createNodeProducer(project: string) {
  type Grant = { session: string; generation: number; token: string };
  type Owner = { grant: Grant; queue: ReturnType<typeof createDeliveryQueue> };
  let active: Owner | undefined;
  type Handshake = { owner?: Owner; pending?: TraceEvent[]; lost: number };
  let connecting: Handshake | undefined;
  async function acquire() {
    if (active) {
      const current = active;
      const reply = await localCall(project, {
        version: 1,
        op: "status",
        ...current.grant,
      });
      if (reply.status === "ok") return current;
      current.queue.dispose();
      active = undefined;
    }
    const { status, session, generation, token, capabilities } =
      await localCall(project, { version: 1, op: "node" });
    if (
      status !== "ok" ||
      !session ||
      !token ||
      generation === undefined ||
      !capabilities?.includes("batch")
    )
      return;
    const grant = { session, generation, token };
    const queue = createDeliveryQueue(
      (batch) =>
        localCall(project, { version: 1, op: "batch", ...grant, ...batch }),
      (reply) => {
        if (
          (reply?.status === "denied" || reply?.status === "stale") &&
          active?.grant === grant
        )
          active = undefined;
      },
      1,
    );
    return (active = { grant, queue });
  }
  // Pending handshakes share a bounded buffer. Never retain live payloads or
  // allocate a promise continuation for each event during an IPC outage.
  return () => {
    if (!connecting) {
      const state: Handshake = { pending: [], lost: 0 };
      connecting = state;
      void acquire()
        .catch(() => undefined)
        .then((owner) => {
          connecting = undefined;
          state.owner = owner;
          if (owner) {
            owner.queue.skip(state.lost);
            for (const event of state.pending!) owner.queue.push(event);
          }
          state.pending = undefined;
        });
    }
    const state = connecting;
    return (event: TraceEvent) => {
      if (!state.pending) state.owner?.queue.push(event);
      else {
        if (state.pending.length >= 256) {
          state.pending.shift();
          state.lost++;
        }
        state.pending.push(projectTraceEvent(event, "collector"));
      }
    };
  };
}
