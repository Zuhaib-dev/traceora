import {
  createDeliveryQueue,
  type CollectorBatch,
  type CollectorReply,
} from "./connection";
import type { EventEmitter } from "./EventEmitter";

type State =
  | "Offline"
  | "Pairing"
  | "Connected"
  | "Retrying"
  | "Disconnected"
  | "Pairing failed"
  | "Clear unconfirmed"
  | "Revoke unconfirmed";
type Grant = { session: string; generation: number; token: string };
export function browserConnection(emitter: EventEmitter) {
  let transport: typeof fetch | undefined;
  let grant: Grant | undefined;
  let queue: ReturnType<typeof createDeliveryQueue> | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let stop: (() => void) | undefined;
  let revision = 0;
  let readers = 0;
  let snapshot = {
    state: "Offline" as State,
    dropped: 0,
    paired: false,
    readers,
  };
  const observers = new Set<() => void>();
  function publish(state: State, dropped = snapshot.dropped) {
    snapshot = { state, dropped, paired: !!grant, readers };
    for (const observe of observers) {
      try {
        observe();
      } catch {
        /* Isolate status subscribers. */
      }
    }
  }
  async function send(body: object): Promise<CollectorReply> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const response = await transport!("/__traceora/collector", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        redirect: "error",
        mode: "same-origin",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: controller.signal,
        body: JSON.stringify({ version: 1, ...body }),
      });
      const result = (await response.json()) as CollectorReply;
      if (!response.ok || result.version !== 1)
        throw Error("Unsupported protocol");
      return result;
    } catch {
      return { version: 1, status: "retry" };
    } finally {
      clearTimeout(timer);
    }
  }
  function release() {
    readers = 0;
    revision++;
    queue?.dispose();
    queue = undefined;
    clearInterval(heartbeat);
    stop?.();
    stop = undefined;
    grant = undefined;
  }
  function disconnect() {
    if (snapshot.state === "Offline") return;
    const missed = snapshot.dropped + (queue?.pending ?? 0);
    release();
    publish("Disconnected", missed);
  }
  function start(credentials: Grant) {
    grant = credentials;
    const current = revision;
    function update(reply?: CollectorReply, loss = queue?.dropped ?? 0) {
      if (current !== revision) return;
      if (reply?.status === "ok") readers = reply.readers ?? 0;
      if (reply?.status === "stale" || reply?.status === "denied") {
        release();
        publish("Disconnected", Math.max(loss, snapshot.dropped) + 1);
        return;
      }
      publish(
        reply?.status === "ok" ? "Connected" : "Retrying",
        Math.max(snapshot.dropped, loss, reply?.dropped ?? 0),
      );
    }
    queue = createDeliveryQueue(
      (batch: CollectorBatch) =>
        send({ op: "batch", ...credentials, ...batch }),
      update,
    );
    // Subscribe only after pairing. Never replay saved history or imported reports.
    stop = emitter.subscribeChanges((change) => {
      if (change.type === "clear") void control("clear");
      else queue?.push(change.event);
    });
    heartbeat = setInterval(
      () =>
        void send({ op: "status", ...credentials }).then((reply) =>
          update(reply),
        ),
      4000,
    );
    publish("Connected", 0);
  }
  async function control(op: "clear" | "revoke") {
    const credentials = grant;
    if (!credentials) return;
    release();
    const current = revision;
    publish("Retrying");
    const reply = await send({ op, ...credentials });
    if (current !== revision) return;
    if (reply.status !== "ok")
      publish(op === "clear" ? "Clear unconfirmed" : "Revoke unconfirmed");
    else if (op === "clear" && reply.generation !== undefined)
      start({ ...credentials, generation: reply.generation });
    else publish("Offline", 0);
  }
  return {
    subscribe(observer: () => void) {
      observers.add(observer);
      return () => {
        observers.delete(observer);
      };
    },
    snapshot: () => snapshot,
    mount() {
      transport = window.fetch.bind(window);
      window.addEventListener("pagehide", disconnect);
      return () => {
        window.removeEventListener("pagehide", disconnect);
        disconnect();
        transport = undefined;
      };
    },
    async pair(code: string) {
      if (
        !transport ||
        grant ||
        snapshot.state === "Pairing" ||
        snapshot.state === "Retrying"
      )
        return;
      const current = ++revision;
      publish("Pairing");
      const result = await send({ op: "pair", token: code.trim() });
      if (current !== revision) return;
      const { session, generation, token, capabilities } = result;
      if (
        result.status !== "ok" ||
        !session ||
        generation === undefined ||
        !token ||
        !Array.isArray(capabilities) ||
        !["batch", "clear", "revoke"].every((c) => capabilities?.includes(c))
      ) {
        publish("Pairing failed");
        return;
      }
      start({ session, generation, token });
    },
    disconnect,
    revoke: () => control("revoke"),
  };
}
