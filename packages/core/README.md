<div align="center">
  <br/>
  <img src="https://raw.githubusercontent.com/zuhaib-dev/traceora/main/logo.svg" alt="Traceora" width="64" height="64" />
  <h1>@traceora/core</h1>
  <p><strong>The framework-agnostic runtime diagnostics engine.</strong></p>

<a href="https://www.npmjs.com/package/@traceora/core"><img src="https://img.shields.io/npm/v/@traceora/core.svg?style=flat-square&color=099268" alt="npm" /></a>&ensp;
<a href="https://www.npmjs.com/package/@traceora/core"><img src="https://img.shields.io/npm/dm/@traceora/core?style=flat-square&color=099268" alt="downloads" /></a>&ensp;
<a href="https://github.com/zuhaib-dev/traceora/blob/main/LICENSE"><img src="https://img.shields.io/github/license/zuhaib-dev/traceora?style=flat-square&color=099268" alt="license" /></a>
<br/><br/>
</div>

> This package contains the core logic for the entire Traceora ecosystem. It is **completely framework-agnostic** — no React, no Express, no Next.js dependencies. Framework adapters build on top of it.

---

## 📥 Installation

```bash
npm install @traceora/core
```

---

## ✨ What's Inside

| Module                              | Description                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| **`EventStore`**                    | Bounded in-memory buffer that efficiently stores the last _N_ events.                             |
| **`EventEmitter`**                  | Pub/sub system — every event gets a unique ID and a millisecond timestamp.                        |
| **Trace handles**                   | Explicitly propagate a trace ID through `trace.fetch()` for correlated requests.                  |
| **`setupNetworkInstrumentation()`** | Wraps `window.fetch` and `XMLHttpRequest` to capture request/response data and detect duplicates. |
| **`setupErrorInstrumentation()`**   | Hooks `window.onerror` and `unhandledrejection` for automatic error capture.                      |
| **`PerformanceMonitor`**            | Detects spam renders and rapidly repeating network requests.                                      |

---

## 🔧 Usage

Most apps will use `@traceora/core` indirectly through `@traceora/react` or `@traceora/next`. But you can use it standalone in **any** JavaScript / TypeScript environment:

```typescript
import {
  EventStore,
  EventEmitter,
  setupNetworkInstrumentation,
  setupErrorInstrumentation,
  PerformanceMonitor,
} from "@traceora/core";

// 1. Initialize storage + emitter
const store = new EventStore();
const emitter = new EventEmitter(store);

// 2. Auto-intercept fetch & XHR
setupNetworkInstrumentation(emitter);

// 3. Auto-catch global errors
setupErrorInstrumentation(emitter);

// 4. Monitor for performance issues
new PerformanceMonitor(emitter);

// 5. Manually trace a flow
const trace = emitter.startTrace("User_Login");
await trace.fetch("/api/login", { method: "POST" });
```

With network instrumentation active, trace IDs propagate to same-origin requests and origins in `allowedTracingOrigins`. Ordinary requests are recorded as their own traces. Request bodies and headers are omitted unless explicitly enabled in the React provider configuration.

## Diagnostic reports and state capture

```ts
import {
  createDiagnosticReport,
  parseDiagnosticReport,
  instrumentStore,
} from "@traceora/core";

const report = createDiagnosticReport(emitter.getAll());
const restored = parseDiagnosticReport(JSON.stringify(report));
const stop = instrumentStore(applicationStore, emitter, {
  name: "app-store",
  redactPaths: ["auth.token", "profile.email"],
});
```

Reports are limited to 2 MiB and 5,000 events. Review captured fields before sharing. Reports use the `traceora-report` version 1 JSON envelope and are re-sanitized at export/import boundaries. Store instrumentation accepts a `getState`/`subscribe` store interface, so Redux, Zustand, and custom stores can be connected without adding framework dependencies. Configure `redactPaths` for application-specific sensitive fields.

## Performance analysis and OpenTelemetry

`analyzeTracePerformance(events)` returns explainable findings with event IDs for slow network/database operations, long renders, and repeated renders. The React provider also records committed subtree render durations. Use `toOpenTelemetrySpans()` to convert Traceora events to span data, `fromOpenTelemetrySpans()` to import span data, or `attachOpenTelemetryExporter()` to batch events into a host-provided OpenTelemetry sink.

---

## 🔗 Related Packages

| Package                                                                        | Role                                                                |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| [`@traceora/react`](https://www.npmjs.com/package/@traceora/react)             | React bindings & DevTools UI                                        |
| [`@traceora/vite-plugin`](https://www.npmjs.com/package/@traceora/vite-plugin) | Development instrumentation for supported named function components |
| [`@traceora/next`](https://www.npmjs.com/package/@traceora/next)               | Next.js App Router integration                                      |

---

<div align="center">
  <sub>Part of the <a href="https://github.com/zuhaib-dev/traceora">Traceora</a> ecosystem · Built by <a href="https://zuhaibrashid.com">Zuhaib Rashid</a></sub>
</div>
