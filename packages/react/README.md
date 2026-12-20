# @traceora/react

Capture component activity, browser errors and network requests with a single provider in React 18 or 19.

[Package guide](https://traceora-web.vercel.app/docs/react) · [Source preview](https://traceora-web.vercel.app/docs/preview/react) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/react) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

## Install from npm

Start with a Vite app running React and React DOM 18 or 19. Install both packages from the app directory.

```bash
npm install @traceora/core@0.5.0 @traceora/react@0.5.0
```

**v0.5.0** · Wrap your root in `<TraceoraProvider>` and read `useTraceora().getAll()` in a component. Mounting the old panel can cause repeated renders. [Follow the published guide](https://traceora-web.vercel.app/docs/react).

## Work with v0.5.1 from source

The examples below target the unpublished workspace. [Build it locally](https://traceora-web.vercel.app/docs/preview#install) with `pnpm install --frozen-lockfile` and `pnpm build` at the repository root. Use the workspace packages when trying these examples.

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

See the [panel walkthrough](https://traceora-web.vercel.app/docs/preview/devtools), [editor setup](https://traceora-web.vercel.app/docs/preview/vite-plugin) and [store integration](https://traceora-web.vercel.app/docs/preview/state).

[Troubleshooting](https://traceora-web.vercel.app/docs/preview/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
