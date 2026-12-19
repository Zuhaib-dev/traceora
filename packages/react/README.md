<div align="center">
  <br/>
  <img src="https://raw.githubusercontent.com/zuhaib-dev/traceora/main/logo.svg" alt="Traceora" width="64" height="64" />
  <h1>@traceora/react</h1>
  <p><strong>React bindings, Context Providers & DevTools UI for Traceora.</strong></p>

<a href="https://www.npmjs.com/package/@traceora/react"><img src="https://img.shields.io/npm/v/@traceora/react.svg?style=flat-square&color=099268" alt="npm" /></a>&ensp;
<a href="https://www.npmjs.com/package/@traceora/react"><img src="https://img.shields.io/npm/dm/@traceora/react?style=flat-square&color=099268" alt="downloads" /></a>&ensp;
<a href="https://github.com/zuhaib-dev/traceora/blob/main/LICENSE"><img src="https://img.shields.io/github/license/zuhaib-dev/traceora?style=flat-square&color=099268" alt="license" /></a>
<br/><br/>
</div>

> Connects React's lifecycle, your network requests, and unhandled errors into a local event timeline — with a beautiful floating DevTools overlay.

---

## 📥 Installation

```bash
npm install @traceora/react @traceora/core
```

> **Tip:** Also install [`@traceora/vite-plugin`](https://www.npmjs.com/package/@traceora/vite-plugin) to instrument named function components with block bodies.

---

## ✨ Exports

| Export                    | Type      | Description                                                                                                                      |
| ------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `<TraceoraProvider>`      | Component | Initializes the core engine, instruments `fetch`/`XHR`/History API, catches errors, shares the `EventEmitter` via React Context. |
| `<TraceoraErrorBoundary>` | Component | Intercepts React render crashes → logs them to the timeline → shows a fallback UI.                                               |
| `<TraceoraDevtools />`    | Component | Floating, real-time visual timeline for development. Drop it in and go.                                                          |
| `useTrace()`              | Hook      | Start an interaction trace. Its `fetch()` method propagates the trace ID to a request.                                           |
| `useComponentTrace()`     | Hook      | Tracks component mount & render. The Vite plugin injects it into supported named function components.                            |

---

## 🔧 Usage

### 1. Wrap your application

```tsx
import { TraceoraProvider, TraceoraErrorBoundary } from "@traceora/react";

function App() {
  return (
    <TraceoraProvider config={{ devtools: true, storageKey: "my-app" }}>
      <TraceoraErrorBoundary>
        <YourApp />
      </TraceoraErrorBoundary>
    </TraceoraProvider>
  );
}
```

Mount the provider once above your router. The panel sits outside the app profiler and error boundary. Existing `<TraceoraDevtools />` components register the same panel for the lifetime of the provider. Use `devtools: true` if an initial render can fail before registration.

The open state, position, expanded view and filter survive navigation and reloads in the same tab. **Preserve log** saves up to 200 recent event summaries in session storage. They contain labels, URL paths and timing information. Keep sensitive values out of labels and paths. Request payloads, headers, state snapshots, stack traces and console messages stay out of the saved summaries. **Clear history** removes both saved and live events. Set `persistHistory: false` to force memory-only event capture. Use a distinct `storageKey` for each project on a shared origin.

Select a trace to inspect its waterfall. **Pause** freezes the view while capture continues. **Mock** matches fetch by HTTP method, origin and path, ignoring the query string. Mocks expire on page reload. Replay requires opt-in body capture, a complete same-origin request and confirmation. Browser credentials may be sent again. Custom request headers are not replayed.

### 2. Trace interactions manually

```tsx
import { useTrace } from "@traceora/react";

export function UserProfile() {
  const startTrace = useTrace();

  const handleSave = () => {
    // Links this click + any subsequent API calls under one Trace ID
    const trace = startTrace("Save_Profile");

    // Use the trace handle to correlate this request with the interaction.
    void trace.fetch("/api/save", { method: "POST" });
  };

  return <button onClick={handleSave}>Save</button>;
}
```

Instrumentation is enabled in development by default. Set `config={{ enabled: true }}` to opt in elsewhere. Event history is capped at 1,000 by default. Request bodies and headers are excluded unless `captureRequestBodies` or `captureRequestHeaders` is enabled; inspect captured data carefully before enabling either option.

The provider records React subtree commit durations. The **Perf** filter displays evidence-based suggestions for slow renders, requests, and database queries, with links to the captured events. The export button creates a sanitized, versioned diagnostic report; use **Open report** to inspect one offline. Reports may still include application-specific metadata, so review before sharing.

---

## 🔗 Related Packages

| Package                                                                        | Role                                                                |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| [`@traceora/core`](https://www.npmjs.com/package/@traceora/core)               | The underlying event engine                                         |
| [`@traceora/vite-plugin`](https://www.npmjs.com/package/@traceora/vite-plugin) | Development instrumentation for supported named function components |
| [`@traceora/next`](https://www.npmjs.com/package/@traceora/next)               | Next.js-specific integration                                        |
| [`@traceora/playwright`](https://www.npmjs.com/package/@traceora/playwright)   | Attach sanitized diagnostic reports to Playwright tests             |

---

<div align="center">
  <sub>Part of the <a href="https://github.com/zuhaib-dev/traceora">Traceora</a> ecosystem · Built by <a href="https://zuhaibrashid.com">Zuhaib Rashid</a></sub>
</div>
