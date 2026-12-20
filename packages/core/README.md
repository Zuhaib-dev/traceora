# @traceora/core

Create traces, collect events and instrument browser requests without a UI framework.

[Package guide](https://traceora-web.vercel.app/docs/core) · [Source preview](https://traceora-web.vercel.app/docs/preview/core) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/core) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

## Install from npm

Use the runtime directly in a browser or a Node.js app with Web Crypto.

```bash
npm install @traceora/core@0.5.0
```

**v0.5.0** · Use `new EventEmitter(new EventStore(500))` to create a local timeline. In v0.5.0, only call `trace.fetch` with trusted URLs. [Follow the published guide](https://traceora-web.vercel.app/docs/core).

## Work with v0.5.1 from source

The examples below target the unpublished workspace. [Build it locally](https://traceora-web.vercel.app/docs/preview#install) with `pnpm install --frozen-lockfile` and `pnpm build` at the repository root. Use the workspace packages when trying these examples.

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
- [Select state snapshots](https://traceora-web.vercel.app/docs/preview/state) with `instrumentStore` and omit sensitive paths.
- Use `analyzeTracePerformance` to find slow events, then [convert events to OpenTelemetry spans](https://traceora-web.vercel.app/docs/preview/performance).
- [Review JSON reports](https://traceora-web.vercel.app/docs/preview/reports) before sharing. Imports accept version 1 of the report format, up to 2 MiB and 5,000 events.

[Troubleshooting](https://traceora-web.vercel.app/docs/preview/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
