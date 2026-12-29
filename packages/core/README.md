# @traceora/core

[![@traceora/core on npm](https://img.shields.io/npm/v/@traceora/core?logo=npm&color=cb3837)](https://www.npmjs.com/package/@traceora/core) [![@traceora/core monthly downloads](https://img.shields.io/npm/dm/@traceora/core?label=downloads%2Fmonth&color=007d76)](https://www.npmjs.com/package/@traceora/core) [![MIT license](https://img.shields.io/npm/l/@traceora/core?color=6355b5)](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE)

A filter changes but the request log has no context. Start a trace for the interaction and pass its handle through the work you own.

[Package guide](https://traceora-web.vercel.app/docs/core) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/core) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

**v1.0.0** · [Install](#install-from-npm) · [Create an event store](#create-an-event-store) · [Event API](#event-api) · [Verify setup](#verify-setup)

## Install from npm

Use the runtime directly in a browser or a Node.js app with Web Crypto.

```bash
npm install @traceora/core
```

## Usage

### Create an event store

Pass a positive event limit to EventStore. When it fills, older entries drop out first. Use startTrace to group related work and subscribe to listen for new events.

**tracing.ts**

```ts
import { EventEmitter, EventStore } from "@traceora/core";

export const emitter = new EventEmitter(new EventStore(500));
const stop = emitter.subscribe((event) => console.log(event.type));
const trace = emitter.startTrace("Apply filters");
trace.emit({ type: "STATE_CHANGE", source: "Filter changed" });
const events = emitter.getAll();
stop();
```

### Instrument fetch and XMLHttpRequest

Call setupNetworkInstrumentation once in the browser and dispose it when the app unmounts. Skip this step when a React provider already owns instrumentation.

**browser.ts**

```ts
import { setupNetworkInstrumentation } from "@traceora/core";
import { emitter } from "./tracing";

const stop = setupNetworkInstrumentation(emitter);
try {
  await emitter.startTrace("Refresh").fetch("/api/users");
} finally {
  stop?.();
}
```

### Event API

Compare the traceId on the interaction and state events to verify the connection.

| Name                          | Details                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| `emit(event)`                 | Adds a type, source and optional metadata to the timeline with an ID and timestamp.          |
| `startTrace(name, metadata?)` | Returns traceId, emit and fetch. Pass the handle into async work to keep requests connected. |
| `getAll() / clear()`          | Read the current events or empty the store. Clear also signals subscribers.                  |
| `subscribe(listener)`         | Returns an unsubscribe function. Dispose subscriptions during teardown.                      |

### Connect a separate API origin

For a separate API configure trusted origins in browser instrumentation and CORS on the server.

```ts
const stop = setupNetworkInstrumentation(emitter, {
  allowedTracingOrigins: ["http://localhost:4000"],
});
```

| Name                            | Details                                                             |
| ------------------------------- | ------------------------------------------------------------------- |
| `Access-Control-Allow-Origin`   | http://localhost:5173                                               |
| `Access-Control-Allow-Headers`  | Include X-Traceora-TraceId and the other headers your request uses. |
| `Access-Control-Expose-Headers` | Include X-Traceora-Events so browser code can read the response.    |

> Use exact trusted origins. When network instrumentation is connected, trace.fetch respects the provider rules.

### Create a diagnostic report

Pass events from your emitter. This example keeps the most recent 100 entries and adds a custom redaction key. Use parseDiagnosticReport to validate the file before inspecting events.

**report.ts**

```ts
import {
  createDiagnosticReport,
  parseDiagnosticReport,
  type EventEmitter,
} from "@traceora/core";

export function snapshot(emitter: EventEmitter) {
  const report = createDiagnosticReport(emitter.getAll(), {
    maxEvents: 100,
    redactKeys: ["customerName"],
  });
  return parseDiagnosticReport(JSON.stringify(report));
}
```

### More instrumentation

- Use `setupErrorInstrumentation`, `setupConsoleInstrumentation`, `setupRouterInstrumentation` or `setupWebVitals` in a browser. Dispose each listener on teardown.
- [Select state snapshots](https://traceora-web.vercel.app/docs/state) with `instrumentStore` and omit sensitive paths.
- Use `analyzeTracePerformance` to find slow events, then [convert events to OpenTelemetry spans](https://traceora-web.vercel.app/docs/performance).
- [Review JSON reports](https://traceora-web.vercel.app/docs/reports) before sharing. Imports accept version 1 of the report format, up to 2 MiB and 5,000 events.

## Using v1

Use `instrumentQueryClient`, `instrumentZustand` or `instrumentReduxToolkit` with your existing instance and emitter. Dispose each subscription on teardown. See the [adapter examples](https://traceora-web.vercel.app/docs/state#adapters) for lifecycle and privacy details.

## Verify setup

Run the store example and inspect `events`. The interaction and state change should share a trace ID. If older events disappear, check the capacity before increasing it.

Pair with [`@traceora/react`](https://traceora-web.vercel.app/docs/react) for a React provider that owns the emitter.

[Troubleshooting](https://traceora-web.vercel.app/docs/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
