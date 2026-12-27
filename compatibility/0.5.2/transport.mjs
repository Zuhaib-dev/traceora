import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  EventStore,
  EventEmitter,
  setupNetworkInstrumentation,
} from "@traceora/core";
import { traceora, emitTraceEvent } from "@traceora/express";
import { withTraceora, emitTraceEvent as emitNext } from "@traceora/next";

const legacy = JSON.parse(readFileSync("headers.json", "utf8"));
const traceId = legacy.request["x-traceora-traceid"];
const checkout = JSON.parse(readFileSync("checkout.json", "utf8"));
const url = checkout.events[1].metadata.url;

test("a legacy response joins the matching request without duplicating the root", async (t) => {
  const emitter = new EventEmitter(new EventStore());
  const root = emitter.record(checkout.events[0]);
  globalThis.window = {
    location: new URL(url),
    fetch: async (input, init) => {
      assert.equal(
        new Headers(init.headers).get("x-traceora-traceid"),
        traceId,
      );
      return new Response("declined", {
        status: 400,
        headers: legacy.response,
      });
    },
  };
  const stop = setupNetworkInstrumentation(emitter);
  t.after(() => {
    stop();
    delete globalThis.window;
  });
  const response = await window.fetch(url, {
    method: "POST",
    headers: legacy.request,
  });
  assert.equal(await response.text(), "declined");
  const events = emitter.getAll();
  assert.deepEqual(
    events.map((e) => e.type),
    [
      "USER_INTERACTION",
      "NETWORK_REQUEST",
      "DATABASE_QUERY",
      "NETWORK_RESPONSE",
    ],
  );
  const [, request, db, result] = events;
  assert(events.every((e) => e.traceId === traceId));
  assert.equal(request.parentId, root.id);
  assert.equal(db.id, "evt_3");
  assert.equal(db.parentId, request.id);
  assert.equal(db.metadata.server, true);
  assert.equal(result.parentId, request.id);
  assert.equal(result.metadata.status, 400);
});

const query = {
  type: "DATABASE_QUERY",
  source: "Prisma: Order.create",
  duration: 15,
  metadata: { operation: "create", password: "sentinel-secret" },
};
function legacyRead(headers) {
  const raw = headers.get("x-traceora-events");
  assert(raw && Buffer.byteLength(raw) <= 6000);
  assert(!raw.includes("sentinel-secret"));
  const events = JSON.parse(raw);
  assert.equal(events.length, 1);
  const [event] = events;
  assert.equal(event.traceId, traceId);
  assert.equal(event.type, query.type);
  assert.equal(event.source, query.source);
  assert.equal(event.metadata.operation, "create");
  assert.match(event.id, /^[\w.-]{1,128}$/);
  assert(Number.isFinite(event.timestamp));
}

test("Express accepts the 0.5.2 trace header and returns legacy events", () => {
  const headers = new Headers();
  const res = {
    writeHead() {},
    setHeader: (name, value) => headers.set(name, value),
  };
  traceora({ enabled: true })({ headers: legacy.request }, res, () => {
    emitTraceEvent(query);
    res.writeHead(400);
  });
  legacyRead(headers);
});

test("Next accepts the 0.5.2 trace header and returns legacy events", async () => {
  const route = withTraceora(
    async () => {
      emitNext(query);
      return new Response("declined", { status: 400 });
    },
    { enabled: true },
  );
  const response = await route(new Request(url, { headers: legacy.request }));
  assert.equal(response.status, 400);
  legacyRead(response.headers);
});

test("the explicit checkout handle sends a legacy trace ID and preserves state ancestry", async (t) => {
  const emitter = new EventEmitter(new EventStore());
  emitter.canPropagate = (target) => target === url;
  const trace = emitter.startTrace("Checkout");
  const original = globalThis.fetch;
  const captured = [];
  globalThis.fetch = async (input, init) => {
    captured.push(new Request(input, init));
    return new Response("declined", { status: 400 });
  };
  t.after(() => {
    globalThis.fetch = original;
  });
  const response = await trace.fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  assert.equal(captured.length, 1);
  assert.equal(captured[0].headers.get("x-traceora-traceid"), trace.traceId);
  assert.match(trace.traceId, /^[A-Za-z0-9_-]{1,128}$/);
  assert.equal(captured[0].headers.get("content-type"), "application/json");
  assert.equal(await captured[0].text(), "{}");
  assert.equal(response.status, 400);
  const state = trace.emit({
    type: "STATE_CHANGE",
    source: "Checkout failed",
    metadata: { status: response.status },
  });
  assert.equal(state.traceId, trace.traceId);
  assert.equal(state.parentId, emitter.getInteractionId(trace.traceId));
  assert.equal(emitter.getAll()[0].type, "USER_INTERACTION");
});
