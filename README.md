<p align="center"><img src="./logo.svg" width="56" height="56" alt="" /></p>
<h1 align="center">Traceora</h1>
<p align="center">Follow a React click through a request, a database query and a state change.</p>
<p align="center">
<a href="https://traceora-web.vercel.app/docs">Quickstart</a> · <a href="https://traceora-web.vercel.app/docs/installation">Choose your stack</a> · <a href="./examples/react-vite/README.md">Playground</a> · <a href="https://github.com/zuhaib-dev/traceora/issues">Issues</a> · <a href="./CONTRIBUTING.md">Contributing</a>
</p>

Traceora records a bounded timeline in your app. Pass a trace handle into the work you want to follow, inspect slow or failed requests and export a JSON report for a teammate. No Traceora account or hosted collector is required.

**npm v0.5.0** · [Published guides](https://traceora-web.vercel.app/docs) use the browser console to avoid a React panel render loop.

**Source v0.5.1** · [Preview guides](https://traceora-web.vercel.app/docs/preview) cover the isolated panel, tab history and automatic editor detection. This version has not been published.

![Traceora v0.5.1 preview showing a failed checkout, the server error and HTTP 400 in one timeline](./apps/web/public/traceora-devtools.png)

## Try the preview locally

From a v0.5.1 checkout with Node.js 22 and pnpm 12.6.0, build the packages and start the example API.

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm --filter express-server dev
```

In another terminal, run `pnpm --filter react-vite dev`. Open Vite’s local URL, open Traceora, then select **Checkout**. The example intentionally returns HTTP 400. Select **Network** and inspect the payment error in the timeline. Navigate to **Order history** and back to try session persistence.

## Install from npm

For an existing Vite project using React and React DOM 18 or 19, install the published packages.

```bash
npm install @traceora/core@0.5.0 @traceora/react@0.5.0
```

### Wrap your app

Mount the provider above your router so it stays active when you change pages. The error boundary catches render failures.

**src/main.tsx**

```tsx
import { createRoot } from "react-dom/client";
import { TraceoraProvider, TraceoraErrorBoundary } from "@traceora/react";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <TraceoraProvider>
    <TraceoraErrorBoundary>
      <App />
    </TraceoraErrorBoundary>
  </TraceoraProvider>,
);
```

> In v0.5.0, mounting TraceoraDevtools can cause a render loop. This example reads events in the console. Use the v0.5.1 preview to try the fixed panel.

### Trace a button click

Render this button in App. Replace /api/users with a GET endpoint in your app. The click, request and status update share one trace ID.

**src/LoadUsers.tsx**

```tsx
import { useTrace, useTraceora } from "@traceora/react";

export function LoadUsers() {
  const startTrace = useTrace();
  const emitter = useTraceora();

  async function load() {
    const trace = startTrace("Load users");
    const response = await trace.fetch("/api/users");
    trace.emit({
      type: "STATE_CHANGE",
      source: "Users request finished",
      metadata: { status: response.status },
    });
    console.table(
      emitter.getAll().filter((event) => event.traceId === trace.traceId),
    );
  }

  return <button onClick={load}>Load users</button>;
}
```

Start your Vite development server, open the browser console and click Load users. Look for USER_INTERACTION, NETWORK_REQUEST, NETWORK_RESPONSE and STATE_CHANGE with one traceId. If the request returns 404, check the endpoint path. Use only trusted endpoints with `trace.fetch`. To trace server work, add the [Express middleware](https://traceora-web.vercel.app/docs/express) or a [Next.js Route Handler](https://traceora-web.vercel.app/docs/next).

## Packages

| Package                                                     | Use it to                                                                                                 | Links                                                                                                                 |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [`@traceora/core`](./packages/core/README.md)               | Create traces, collect events and instrument browser requests without a UI framework.                     | [Docs](https://traceora-web.vercel.app/docs/core) · [npm](https://www.npmjs.com/package/@traceora/core)               |
| [`@traceora/react`](./packages/react/README.md)             | Capture component activity, browser errors and network requests with a single provider in React 18 or 19. | [Docs](https://traceora-web.vercel.app/docs/react) · [npm](https://www.npmjs.com/package/@traceora/react)             |
| [`@traceora/vite-plugin`](./packages/vite-plugin/README.md) | Add React lifecycle events and jump from an error frame to the source file in your editor.                | [Docs](https://traceora-web.vercel.app/docs/vite-plugin) · [npm](https://www.npmjs.com/package/@traceora/vite-plugin) |
| [`@traceora/express`](./packages/express/README.md)         | Send events from Express 4 or 5 back to the browser that made the request.                                | [Docs](https://traceora-web.vercel.app/docs/express) · [npm](https://www.npmjs.com/package/@traceora/express)         |
| [`@traceora/node`](./packages/node/README.md)               | Collect events across async calls and measure Prisma or Mongoose operations inside a request.             | [Docs](https://traceora-web.vercel.app/docs/node) · [npm](https://www.npmjs.com/package/@traceora/node)               |
| [`@traceora/next`](./packages/next/README.md)               | Connect App Router navigation, Route Handlers and server work using the Node.js runtime.                  | [Docs](https://traceora-web.vercel.app/docs/next) · [npm](https://www.npmjs.com/package/@traceora/next)               |
| [`@traceora/playwright`](./packages/playwright/README.md)   | Attach a JSON timeline to unexpected Playwright results and reopen the report in Traceora DevTools.       | [Docs](https://traceora-web.vercel.app/docs/playwright) · [npm](https://www.npmjs.com/package/@traceora/playwright)   |

## Debugging workflows

- [Inspect a trace](https://traceora-web.vercel.app/docs/preview/devtools) and compare a real response with a local mock.
- [Inspect a state change](https://traceora-web.vercel.app/docs/state) without copying the entire store.
- [Check slow requests](https://traceora-web.vercel.app/docs/performance) and send spans to your own OpenTelemetry adapter.
- [Save a report](https://traceora-web.vercel.app/docs/reports) or [attach it to a Playwright failure](https://traceora-web.vercel.app/docs/playwright).
- [Troubleshoot missing events](https://traceora-web.vercel.app/docs/troubleshooting) and [compare releases](https://traceora-web.vercel.app/docs/releases).

## Data and privacy

Request bodies, headers and database arguments are excluded by default. In the preview, the React provider can retain 200 recent event summaries in the same tab. Set `persistHistory: false` to keep events in memory only. Review paths, error messages and application metadata before sharing reports. Use trusted development environments for the server adapters and editor bridge.

## Contribute

Read the [architecture and development guide](./docs/README.md), [contribution guide](./CONTRIBUTING.md) and [security policy](./SECURITY.md). Run `pnpm --filter @traceora/web dev` to work on the docs locally.

[MIT](./LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
