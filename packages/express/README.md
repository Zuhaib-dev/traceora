<div align="center">
  <br/>
  <img src="https://raw.githubusercontent.com/zuhaib-dev/traceora/main/logo.svg" alt="Traceora" width="64" height="64" />
  <h1>@traceora/express</h1>
  <p><strong>Trace correlation and backend event capture for Express.js.</strong></p>

<a href="https://www.npmjs.com/package/@traceora/express"><img src="https://img.shields.io/npm/v/@traceora/express.svg?style=flat-square&color=099268" alt="npm" /></a>&ensp;
<a href="https://www.npmjs.com/package/@traceora/express"><img src="https://img.shields.io/npm/dm/@traceora/express?style=flat-square&color=099268" alt="downloads" /></a>&ensp;
<a href="https://github.com/zuhaib-dev/traceora/blob/main/LICENSE"><img src="https://img.shields.io/github/license/zuhaib-dev/traceora?style=flat-square&color=099268" alt="license" /></a>
<br/><br/>
</div>

> Correlates explicitly traced frontend requests with Express-side events through response headers. No WebSocket or Redis service is required; configure CORS and tracing explicitly for your deployment.

---

## 📥 Installation

```bash
npm install @traceora/express express cors
```

---

## 🔧 Quick Start

Two steps: add CORS headers, add the middleware.

```ts
import express from "express";
import cors from "cors";
import { traceora } from "@traceora/express";
import { emitTraceEvent } from "@traceora/express";

const app = express();

// 1. MUST expose the custom header so the browser can read it
app.use(
  cors({
    origin: "http://localhost:5173",
    exposedHeaders: ["X-Traceora-Events"],
  }),
);

// 2. Add Traceora middleware BEFORE your routes
app.use(traceora());

// 3. Emit backend events anywhere — no need to pass `req` around
app.get("/api/users", async (req, res) => {
  emitTraceEvent({
    type: "DATABASE_QUERY",
    source: "MySQL",
    metadata: {
      query: "SELECT * FROM users WHERE active = 1",
      durationMs: 145,
    },
  });

  res.json({ success: true });
});

app.listen(4000);
```

---

## ⚙️ How It Works

```
React Frontend                       Express Backend
──────────────                       ───────────────
1. fetch('/api/users')
   + X-Traceora-TraceId header  →  2. Middleware reads TraceId
                                       Creates AsyncLocalStorage context

                                    3. emitTraceEvent() pushes events
                                       into the current request's store
                                       (works anywhere — controllers,
                                       services, deeply nested code)

                                    4. Before sending response, middleware
                                       serializes events into:
                                       X-Traceora-Events header

5. Frontend reads header       ←
   Merges backend events into
   the same timeline under the
   same Trace ID

6. DevTools renders backend
   events inline with frontend
```

---

## 🗄️ Auto-Track Database Queries

No manual `emitTraceEvent()` needed for database operations:

<details>
<summary><strong>Prisma</strong></summary>

```ts
import { PrismaClient } from "@prisma/client";
import { traceoraPrismaExtension } from "@traceora/express";

const prisma = new PrismaClient().$extends(traceoraPrismaExtension());
```

</details>

<details>
<summary><strong>Mongoose</strong></summary>

```ts
import mongoose from "mongoose";
import { traceoraMongoosePlugin } from "@traceora/express";

mongoose.plugin(traceoraMongoosePlugin);
```

</details>

---

## 📖 API Reference

### `traceora(options?)`

Tracing defaults to `NODE_ENV=development`. Set this when starting Express locally. With a separate frontend origin, set `allowedTracingOrigins` on the React provider and restrict CORS to that origin. The server also accepts `{ enabled: true, allowedOrigins: ["http://localhost:5173"] }` for a trusted local environment. Origin filtering checks supplied Origin headers only. Keep this middleware off public servers.

Events must be emitted before headers are committed, including for streaming responses. The response carries up to 6,000 ASCII bytes of recent events. Large events can be omitted.

Returns the Express middleware function. Must be used **after** `cors()` and **before** your routes.

### `emitTraceEvent(event)`

```ts
emitTraceEvent(event: Omit<TraceEvent, 'id' | 'traceId' | 'timestamp'>): void
```

Pushes an event into the current request's trace context. If called outside an active HTTP request (or the frontend didn't initiate a trace), it safely no-ops.

---

## 🔗 Related Packages

| Package                                                            | Role                                             |
| ------------------------------------------------------------------ | ------------------------------------------------ |
| [`@traceora/node`](https://www.npmjs.com/package/@traceora/node)   | Shared backend primitives (used by this package) |
| [`@traceora/react`](https://www.npmjs.com/package/@traceora/react) | Frontend counterpart that sends the Trace ID     |
| [`@traceora/core`](https://www.npmjs.com/package/@traceora/core)   | The underlying event engine                      |

---

<div align="center">
  <sub>Part of the <a href="https://github.com/zuhaib-dev/traceora">Traceora</a> ecosystem · Built by <a href="https://zuhaibrashid.com">Zuhaib Rashid</a></sub>
</div>
