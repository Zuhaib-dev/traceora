// This fixture is compiled outside the workspace against extracted npm archives.
import type baseline from "./runtime.json";
import * as React from "react";

import * as core from "@traceora/core";
import {
  TraceoraDevtools,
  TraceoraErrorBoundary,
  TraceoraProvider,
  useTrace,
  useTraceora,
  useComponentTrace,
  type TraceoraProviderConfig,
} from "@traceora/react";
import { TraceoraNextProvider } from "@traceora/next/client";
import { traceAction, withTraceora } from "@traceora/next";
import { traceora } from "@traceora/express";
import * as server from "@traceora/node";
import * as playwright from "@traceora/playwright";
import { traceoraPlugin } from "@traceora/vite-plugin";

// Every frozen runtime value must also be visible in the published declarations.
type Modules = {
  "@traceora/core": typeof import("@traceora/core");
  "@traceora/react": typeof import("@traceora/react");
  "@traceora/node": typeof import("@traceora/node");
  "@traceora/next": typeof import("@traceora/next");
  "@traceora/next/client": typeof import("@traceora/next/client");
  "@traceora/playwright": typeof import("@traceora/playwright");
  "@traceora/express": typeof import("@traceora/express");
  "@traceora/vite-plugin": typeof import("@traceora/vite-plugin");
};
type Missing = {
  [K in keyof typeof baseline]: Exclude<
    keyof (typeof baseline)[K],
    keyof Modules[K]
  >;
}[keyof typeof baseline];
type RequireNone<T extends never> = T;
export type MissingExports = RequireNone<Missing>;

const network: core.NetworkInstrumentationConfig = {
  allowedTracingOrigins: ["https://local.test", /localhost/],
  captureRequestBodies: false,
  captureRequestHeaders: false,
};
const config: TraceoraProviderConfig = {
  ...network,
  enabled: true,
  storageKey: "checkout",
  persistHistory: true,
  devtools: true,
  maxEvents: 1000,
};
function Checkout() {
  useComponentTrace("Checkout");
  const emitter: core.EventEmitter = useTraceora();
  const start = useTrace();
  return (
    <button
      onClick={async () => {
        const trace = start("checkout");
        const response: Response = await trace.fetch("/api/orders", {
          method: "POST",
        });
        trace.emit({
          type: "STATE_CHANGE",
          metadata: { status: response.status },
        });
        emitter.getAll();
      }}
    >
      Checkout
    </button>
  );
}
export const app = (
  <TraceoraProvider config={config}>
    <TraceoraErrorBoundary fallback={<span>Failed</span>}>
      <Checkout />
    </TraceoraErrorBoundary>
    <TraceoraDevtools />
  </TraceoraProvider>
);
export const nextApp = (
  <TraceoraNextProvider config={config}>
    <Checkout />
  </TraceoraNextProvider>
);

const store = new core.EventStore(200);
const emitter = new core.EventEmitter(store, true);
const trace: core.TraceHandle = emitter.startTrace("Checkout");
const type: core.TraceEventType = "STATE_CHANGE";
const event: core.TraceEvent = trace.emit({ type, source: "cart" });
store.add(event);
emitter.record(event);
emitter.subscribe((e) => e.id)();
const options: core.DiagnosticReportOptions = {
  maxEvents: 50,
  redactKeys: ["customer"],
};
const report: core.TraceoraDiagnosticReport = core.createDiagnosticReport(
  store.getAll(),
  options,
);
core.parseDiagnosticReport(JSON.stringify(report));
const spans: core.OpenTelemetrySpanData[] = core.toOpenTelemetrySpans(
  report.events,
);
core.createOpenTelemetryExporter((batch) => {
  void batch.length;
})([event]);
export function importSpans(batch: core.OpenTelemetrySpanInput[]) {
  return core.fromOpenTelemetrySpans(batch);
}
export const firstSpan = spans[0];
export const mock: core.RequestMock = { status: 400, body: { ok: false } };
export function watch(state: core.ObservableStore<{ cart: number }>) {
  const options: core.StoreTraceOptions<{ cart: number }> = {
    select: (s) => s.cart,
    redactPaths: ["email"],
  };
  return core.instrumentStore(state, emitter, options);
}
const backend: server.TraceoraServerOptions = {
  enabled: true,
  allowedOrigins: ["https://local.test"],
};
export const middleware = traceora(backend);
export const route = withTraceora(async (req: Request) => {
  const context: server.TraceoraContext | undefined =
    server.getTraceoraContext();
  server.emitTraceEvent({ type: "DATABASE_QUERY", duration: 12 });
  return Response.json({ url: req.url, traceId: context?.traceId });
}, backend);
export const action: (id: string) => Promise<string> = traceAction(
  "checkout",
  async (id: string) => id,
);
export const plugin = traceoraPlugin({ editor: "cursor" });
export function attach(
  page: playwright.TraceoraPage,
  info: playwright.TraceoraTestInfo,
): Promise<boolean> {
  const options: playwright.AttachTraceoraOptions = {
    onlyOnFailure: true,
    maxEvents: 200,
  };
  return playwright.attachTraceoraReport([page], info, options);
}
