# @traceora/next

Connect App Router navigation, Route Handlers and server work using the Node.js runtime.

[Package guide](https://traceora-web.vercel.app/docs/next) · [Source preview](https://traceora-web.vercel.app/docs/preview/next) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/next) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

## Install from npm

Use Next.js 13–16 with React 18 or 19. Install the React adapter directly when importing useTrace in client components.

```bash
npm install @traceora/next@0.5.0 @traceora/react@0.5.0
```

**v0.5.0** · Use the React provider directly to avoid repeated panel renders. Apply `withTraceora` only in development. [Follow the published guide](https://traceora-web.vercel.app/docs/next).

## Work with v0.5.1 from source

The examples below target the unpublished workspace. [Build it locally](https://traceora-web.vercel.app/docs/preview#install) with `pnpm install --frozen-lockfile` and `pnpm build` at the repository root. Use the workspace packages when trying these examples.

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

Import server functions from the main entry point. The [client example](https://traceora-web.vercel.app/docs/preview/next#client) makes a request to this route.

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

Use `config={{ persistHistory: false }}` on TraceoraNextProvider to disable saved history. See the [browser options](https://traceora-web.vercel.app/docs/preview/react) and [Prisma and Mongoose setup](https://traceora-web.vercel.app/docs/preview/node). The server entry point also exports both database adapters.

[Troubleshooting](https://traceora-web.vercel.app/docs/preview/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
