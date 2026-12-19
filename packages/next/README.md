<div align="center">
  <br/>
  <img src="https://raw.githubusercontent.com/zuhaib-dev/traceora/main/logo.svg" alt="Traceora" width="64" height="64" />
  <h1>@traceora/next</h1>
  <p><strong>Client diagnostics and trace correlation for the Next.js App Router.</strong></p>

<a href="https://www.npmjs.com/package/@traceora/next"><img src="https://img.shields.io/npm/v/@traceora/next.svg?style=flat-square&color=099268" alt="npm" /></a>&ensp;
<a href="https://www.npmjs.com/package/@traceora/next"><img src="https://img.shields.io/npm/dm/@traceora/next?style=flat-square&color=099268" alt="downloads" /></a>&ensp;
<a href="https://github.com/zuhaib-dev/traceora/blob/main/LICENSE"><img src="https://img.shields.io/github/license/zuhaib-dev/traceora?style=flat-square&color=099268" alt="license" /></a>
<br/><br/>
</div>

> Adds client diagnostics and trace correlation for Route Handlers. Server Action traces are collected on the server and require an `onTrace` callback for access; they are not automatically joined to the browser timeline.

---

## 📥 Installation

```bash
npm install @traceora/next
```

---

## ✨ Exports

| Export                      | Type             | Description                                                                                               |
| --------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------- |
| `<TraceoraNextProvider>`    | Client Component | Frontend provider — initializes tracing, instruments `fetch`/`XHR`, adds DevTools overlay.                |
| `withTraceora()`            | HOF              | Wraps Route Handlers to establish a backend trace context and inject events into the response.            |
| `traceAction()`             | HOF              | Captures a Server Action and nested backend events; provide `onTrace` to receive its server-local events. |
| `emitTraceEvent()`          | Function         | Manually emit a backend event within a traced request.                                                    |
| `traceoraPrismaExtension()` | Prisma Extension | Auto-traces every Prisma query within a request.                                                          |
| `traceoraMongoosePlugin`    | Mongoose Plugin  | Auto-traces supported Mongoose operations within a request.                                               |

---

## 🔧 Usage

### 1. Client Provider

Wrap your root layout to enable frontend tracing:

```tsx
// app/layout.tsx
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

### 2. Trace Route Handlers

Wrap your API routes with `withTraceora` to bridge backend events to the frontend:

```ts
// app/api/users/route.ts
import { NextResponse } from "next/server";
import { withTraceora, emitTraceEvent } from "@traceora/next";

export const GET = withTraceora(async (req: Request) => {
  emitTraceEvent({
    type: "STATE_CHANGE",
    source: "Next.js API",
    metadata: { info: "Fetching users..." },
  });

  return NextResponse.json({ users: [] });
});
```

Use the Node.js runtime. Route tracing defaults to development. `withTraceora(handler, { enabled, allowedOrigins })` accepts an explicit switch and a list of permitted Origin headers. Keep traced routes private. Immutable responses and events after header commit cannot carry new diagnostics. Set `config={{ persistHistory: false }}` on the client provider to disable tab history.

### 3. Trace Server Actions

Wrap Server Actions with `traceAction` to capture execution time and receive the resulting server-local events:

```ts
"use server";
import { traceAction } from "@traceora/next";

export const createUser = traceAction(
  "createUserAction",
  async (data: unknown) => {
    // Your action logic...
    return { success: true };
  },
  (events) => {
    // Forward to your own development logger or storage if needed.
    console.debug(events);
  },
);
```

`traceAction` does not automatically return its events to the browser or correlate them with a client trace.

### 4. Auto-Track Database Queries

Connect an ORM to trace supported queries within a request.

<details>
<summary><strong>Prisma</strong></summary>

```ts
import { PrismaClient } from "@prisma/client";
import { traceoraPrismaExtension } from "@traceora/next";

const prisma = new PrismaClient().$extends(traceoraPrismaExtension());
```

</details>

<details>
<summary><strong>Mongoose</strong></summary>

```ts
import mongoose from "mongoose";
import { traceoraMongoosePlugin } from "@traceora/next";

mongoose.plugin(traceoraMongoosePlugin);
```

</details>

---

## 🔗 Related Packages

| Package                                                            | Role                                                        |
| ------------------------------------------------------------------ | ----------------------------------------------------------- |
| [`@traceora/core`](https://www.npmjs.com/package/@traceora/core)   | The underlying event engine                                 |
| [`@traceora/react`](https://www.npmjs.com/package/@traceora/react) | React bindings (used internally by the Next.js provider)    |
| [`@traceora/node`](https://www.npmjs.com/package/@traceora/node)   | Shared backend primitives (`AsyncLocalStorage`, DB plugins) |

---

<div align="center">
  <sub>Part of the <a href="https://github.com/zuhaib-dev/traceora">Traceora</a> ecosystem · Built by <a href="https://zuhaibrashid.com">Zuhaib Rashid</a></sub>
</div>
