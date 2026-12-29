# @traceora/next

[![@traceora/next on npm](https://img.shields.io/npm/v/@traceora/next?logo=npm&color=cb3837)](https://www.npmjs.com/package/@traceora/next) [![@traceora/next monthly downloads](https://img.shields.io/npm/dm/@traceora/next?label=downloads%2Fmonth&color=007d76)](https://www.npmjs.com/package/@traceora/next) [![MIT license](https://img.shields.io/npm/l/@traceora/next?color=6355b5)](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE)

Connect an App Router interaction to work in a Node.js Route Handler. Keep the provider in the layout so it survives client navigation.

[Package guide](https://traceora-web.vercel.app/docs/next) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/next) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

**v1.0.0** · [Install](#install-from-npm) · [Wrap the root layout](#wrap-the-root-layout) · [Trace a Route Handler](#trace-a-route-handler) · [Verify setup](#verify-setup)

## Install from npm

Use Next.js 13–16 with React 18 or 19. Install the React adapter directly when importing useTrace in client components.

```bash
npm install @traceora/next @traceora/react
```

## Usage

### Wrap the root layout

Import the client provider through the /client entry point. It includes the error boundary and development panel. Keep the layout itself a Server Component.

**app/layout.tsx**

```tsx
import { TraceoraNextProvider } from "@traceora/next/client";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <TraceoraNextProvider>{children}</TraceoraNextProvider>
      </body>
    </html>
  );
}
```

### Trace a Route Handler

Import server functions from the main entry point. The [client example](https://traceora-web.vercel.app/docs/next#client) makes a request to this route.

**app/api/users/route.ts**

```ts
import { withTraceora, emitTraceEvent } from "@traceora/next";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function users() {
  emitTraceEvent({ type: "STATE_CHANGE", source: "Users API" });
  return Response.json([{ id: 1 }]);
}

export const GET = withTraceora(users);
```

### Inspect Server Actions

Wrap an async function with traceAction(name, action, onTrace). Use the optional callback to read the captured events on the server. A standalone action does not send a Route Handler response header.

**app/actions.ts**

```ts
"use server";

import { traceAction } from "@traceora/next";

const update = traceAction(
  "Update preferences",
  async (theme: string) => ({ theme }),
  (events) => console.info("Action event count", events.length),
);

export async function updateTheme(theme: string) {
  return update(theme);
}
```

### Verify the round trip

Run the server with NODE_ENV=development. Call /api/users with trace.fetch from the quickstart. Inspect the request and response headers in the browser Network tab.

| Name                 | Details                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| `X-Traceora-TraceId` | The request carries an ID of 1–128 letters, digits, underscores or hyphens.                      |
| `X-Traceora-Events`  | The response includes events emitted while handling that ID. Look for Users API in the timeline. |

> The server defaults to development only. Set enabled explicitly in a test environment. The optional allowedOrigins list checks requests with an Origin header and does not replace authentication or CORS.

### Runtime and storage

Use `withTraceora(handler, { enabled, allowedOrigins })` for explicit server settings. Use a fresh response with writable headers. Keep traced routes private. A standalone Server Action exposes events to its callback on the server.

Use `config={{ persistHistory: false }}` on TraceoraNextProvider to disable saved history. See the [browser options](https://traceora-web.vercel.app/docs/react) and [Prisma and Mongoose setup](https://traceora-web.vercel.app/docs/node). The server entry point also exports both database adapters.

## Using v1

To deliver late events from a Node.js Route Handler, pass a development-only `producer` to `withTraceora`. Create it once with `createNodeProducer` from `@traceora/node`. A paired browser must propagate the request ID. Standard header tracing works independently.

## Verify setup

Trigger the users request from a client component. Check for **Users API** in the trace. If it is missing, verify the Node runtime and that the request reached the handler.

Pair with [`@traceora/node`](https://traceora-web.vercel.app/docs/node) for Prisma and Mongoose examples.

[Troubleshooting](https://traceora-web.vercel.app/docs/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
