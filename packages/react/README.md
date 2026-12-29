# @traceora/react

[![@traceora/react on npm](https://img.shields.io/npm/v/@traceora/react?logo=npm&color=cb3837)](https://www.npmjs.com/package/@traceora/react) [![@traceora/react monthly downloads](https://img.shields.io/npm/dm/@traceora/react?label=downloads%2Fmonth&color=007d76)](https://www.npmjs.com/package/@traceora/react) [![MIT license](https://img.shields.io/npm/l/@traceora/react?color=6355b5)](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE)

A request finishes after the user changes routes. Keep the provider above the router and inspect the original click when you return.

[Package guide](https://traceora-web.vercel.app/docs/react) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/react) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

**v1.0.0** · [Install](#install-from-npm) · [Wrap your app](#wrap-your-app) · [Keep the panel open](#keep-the-panel-open) · [Verify setup](#verify-setup)

## Install from npm

Start with a Vite app running React and React DOM 18 or 19. Install both packages from the app directory.

```bash
npm install @traceora/core @traceora/react
```

## Usage

### Wrap your app

Mount the provider above your router so it stays active when you change pages. The error boundary catches render failures.

**src/main.tsx**

```tsx
import { createRoot } from "react-dom/client";
import { TraceoraProvider, TraceoraErrorBoundary } from "@traceora/react";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <TraceoraProvider config={{ devtools: true, storageKey: "my-app" }}>
    <TraceoraErrorBoundary>
      <App />
    </TraceoraErrorBoundary>
  </TraceoraProvider>,
);
```

### Trace a button click

Render this button in App. Replace /api/users with a GET endpoint in your app. The click, request and status update share one trace ID.

**src/LoadUsers.tsx**

```tsx
import { useTrace } from "@traceora/react";

export function LoadUsers() {
  const startTrace = useTrace();

  async function load() {
    const trace = startTrace("Load users");
    const response = await trace.fetch("/api/users");
    trace.emit({
      type: "STATE_CHANGE",
      source: "Users request finished",
      metadata: { status: response.status },
    });
  }

  return <button onClick={load}>Load users</button>;
}
```

### Track a component

Call useComponentTrace at the top of a component for mount, render and unmount events. Skip the manual hook on components already instrumented by Vite. Use useTraceora to access the provider’s emitter.

**UserCount.tsx**

```tsx
import { useComponentTrace } from "@traceora/react";

export function UserCount({ count }: { count: number }) {
  useComponentTrace("UserCount");
  return <output>{count} users</output>;
}
```

### Provider configuration

Pass these options through the config prop. Keep sensitive data out of event names and metadata.

| Name                    | Details                                                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`               | Browser instrumentation defaults to development. Enable explicitly for a dedicated test build.                                   |
| `maxEvents`             | Live event limit. Defaults to 1,000.                                                                                             |
| `allowedTracingOrigins` | Add trusted origins for automatic trace headers. Same-origin requests are included.                                              |
| `captureRequestBodies`  | Off by default. Opt in only with test data.                                                                                      |
| `captureRequestHeaders` | Off by default. Captured headers can contain credentials.                                                                        |
| `devtools`              | Set true to render the panel outside the profiled tree. The older TraceoraDevtools child also works when this option is omitted. |
| `storageKey`            | Namespace tab preferences and history by project. Defaults to default.                                                           |
| `persistHistory`        | Set false to disable session history. The live timeline remains available.                                                       |

### Inspect the timeline

Start your development server, open the app and click Load users. Open the floating Traceora button and select the request. Check its status, duration and trace ID. A 404 still records a response. Check the endpoint if you expected a 200.

> For server events, add the Express middleware or wrap a Next.js Route Handler. A browser request alone only shows the client side.

### Keep the panel open

Keep one provider mounted across routes. Use a separate `storageKey` for each project sharing an origin. The panel remembers its position, filter and open state in the same tab. **Preserve log** saves up to 200 recent event summaries. Turn it off or set `persistHistory: false` for memory-only events. **Clear history** removes live and saved entries.

Headers, request bodies, state snapshots and stack traces stay out of saved summaries. Paths and labels can still contain personal details. Review reports before sharing.

See the [panel walkthrough](https://traceora-web.vercel.app/docs/devtools), [editor setup](https://traceora-web.vercel.app/docs/vite-plugin) and [store integration](https://traceora-web.vercel.app/docs/state).

## Using v1

Enable `autoTrace: true` on the provider to group synchronous fetch, XHR and navigation work with trusted interactions. Keep `trace.fetch` for work after an await. In **Network**, try `method:POST status:4xx` to find a failed submission.

## Verify setup

Click **Load users**. The trace should include a fetch and **Users request finished**. A missing API can still produce a visible HTTP error. If the panel resets, check provider placement and the storage key.

Pair with [`@traceora/vite-plugin`](https://traceora-web.vercel.app/docs/vite-plugin) for component instrumentation and editor links.

[Troubleshooting](https://traceora-web.vercel.app/docs/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
