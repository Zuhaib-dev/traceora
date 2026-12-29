<p align="center"><img src="./logo.svg" width="56" height="56" alt="" /></p>
<h1 align="center">Traceora</h1>
<p align="center">Follow a React click through a request, a database query and a state change.</p>
<p align="center">
<a href="https://www.npmjs.com/package/@traceora/core"><img alt="@traceora/core on npm" src="https://img.shields.io/npm/v/@traceora/core?label=core%20npm&amp;logo=npm&amp;color=cb3837" /></a>
<a href="https://www.npmjs.com/package/@traceora/core"><img alt="@traceora/core monthly downloads" src="https://img.shields.io/npm/dm/@traceora/core?label=core%20downloads%2Fmonth&amp;color=007d76" /></a>
<a href="https://github.com/zuhaib-dev/traceora/blob/main/LICENSE"><img alt="MIT license" src="https://img.shields.io/npm/l/@traceora/core?color=6355b5" /></a>
<a href="https://github.com/zuhaib-dev/traceora/actions/workflows/ci.yml"><img alt="CI status" src="https://img.shields.io/github/actions/workflow/status/zuhaib-dev/traceora/ci.yml?branch=main&amp;label=CI" /></a>
</p>
<p align="center">
<a href="https://traceora-web.vercel.app/docs">Quickstart</a> · <a href="https://traceora-web.vercel.app/docs/installation">Choose your stack</a> · <a href="./examples/react-vite/README.md">Playground</a> · <a href="https://github.com/zuhaib-dev/traceora/issues">Issues</a> · <a href="./CONTRIBUTING.md">Contributing</a>
</p>

A customer clicks **Checkout** and the UI shows an error. Open the trace to see the POST, the server work behind it, the HTTP 400 and the state change that followed. Traceora keeps this timeline local to your app.

| Start here                                                 | What you’ll use                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| [Add Traceora to a React app](#install-from-npm)           | **v1.0.0** · A provider, a trace handle and the in-app panel              |
| [Reproduce a failed checkout](#try-the-playground-locally) | **Local example** · Vite, React and Express with synthetic data           |
| [Ask an assistant about a trace](#connect-an-assistant)    | **Local MCP** · A reviewed report or a live session with read-only access |

![Traceora DevTools showing a failed checkout, the server error and HTTP 400 in one timeline](./apps/web/public/traceora-devtools.png)

## Install from npm

For an existing Vite project using React and React DOM 18 or 19, install the browser packages.

```bash
npm install @traceora/core @traceora/react
```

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

Start your app, click **Load users** and open Traceora. Select the click to inspect its request and status update in the same timeline.

## Try the playground locally

From a repository checkout with Node.js 22.13+ and pnpm 12.6.0, build the packages and start the example API.

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm --filter express-server dev
```

In another terminal, run `pnpm --filter react-vite dev`. Open Vite’s local URL, open Traceora, then select **Checkout**. The example intentionally returns HTTP 400. Select **Network** and inspect the payment error in the timeline. Navigate to **Order history** and back to try session persistence.

## Connect an assistant

Install the CLI in a project with Node 22.13 or newer. It includes the read-only MCP server and a saved checkout report.

```sh
npm install -D @traceora/cli
npx traceora mcp setup
```

Choose **codex** and **demo**, review the config path and confirm. Restart Codex and ask in a new conversation:

> Use traceora-demo to call traceora_issues. Which request failed? Show the event IDs and tell me what the trace cannot prove.

The sample records HTTP 400 at `evt_4`. You can check the answer against the [five-event report](./tools/mcp/demo.json). No API server or live permissions are needed for the demo.

- [Pair a live session](./docs/phase-10.5.md) with a temporary grant. A cloud assistant may forward tool results to its provider.
- [Compare automatic and explicit tracing](./docs/phase-2.md) across a click, fetch and navigation.
- [Investigate repeated requests](./docs/phase-4.md) or [trace a TanStack Query mutation and store rollback](./docs/phase-7.md).
- [Migrate to v1 or roll back](./docs/migration.md) without changing your production deployment.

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
| [`@traceora/cli`](./tools/cli/README.md)                    | Configure instrumentation, register an assistant and diagnose setup.                                      | [Docs](https://traceora-web.vercel.app/docs/cli) · [npm](https://www.npmjs.com/package/@traceora/cli)                 |
| [`@traceora/mcp`](./tools/mcp/README.md)                    | Read a report or paired session over stdio.                                                               | [Docs](https://traceora-web.vercel.app/docs/mcp) · [npm](https://www.npmjs.com/package/@traceora/mcp)                 |

## Debugging workflows

- [Inspect a trace](https://traceora-web.vercel.app/docs/devtools) and compare a real response with a local mock.
- [Inspect a state change](https://traceora-web.vercel.app/docs/state) without copying the entire store.
- [Check slow requests](https://traceora-web.vercel.app/docs/performance) and send spans to your own OpenTelemetry adapter.
- [Save a report](https://traceora-web.vercel.app/docs/reports) or [attach it to a Playwright failure](https://traceora-web.vercel.app/docs/playwright).
- [Troubleshoot missing events](https://traceora-web.vercel.app/docs/troubleshooting) and [compare releases](https://traceora-web.vercel.app/docs/releases).

## Data and privacy

Request bodies, headers and database arguments are excluded by default. The React provider can retain 200 recent event summaries in the same tab. Set `persistHistory: false` to keep events in memory only. Review paths, error messages and application metadata before sharing reports. Use trusted development environments for the server adapters and editor bridge.

## Contribute

Read the [architecture and development guide](./docs/README.md), [contribution guide](./CONTRIBUTING.md) and [security policy](./SECURITY.md). Run `pnpm --filter @traceora/web dev` to work on the docs locally.

[MIT](./LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
