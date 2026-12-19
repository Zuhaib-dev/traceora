<div align="center">
  <br/>
  <img src="./logo.svg" alt="Traceora" width="100" height="100" />
  <h1>Traceora</h1>
  <p><strong>Next-Generation Runtime Intelligence & Telemetry for Modern Applications</strong></p>

  <p>
    <a href="https://traceora-web.vercel.app/"><strong>Website</strong></a>&ensp;·&ensp;
    <a href="./docs/README.md"><strong>Docs</strong></a>&ensp;·&ensp;
    <a href="https://www.npmjs.com/package/@traceora/core"><strong>NPM</strong></a>&ensp;·&ensp;
    <a href="https://github.com/zuhaib-dev/traceora/issues"><strong>Issues</strong></a>&ensp;·&ensp;
    <a href="./CONTRIBUTING.md"><strong>Contributing</strong></a>
  </p>

  <p>
    <a href="https://www.npmjs.com/package/@traceora/core"><img src="https://img.shields.io/npm/v/@traceora/core.svg?style=flat-square&color=099268&label=core" alt="core version" /></a>&ensp;
    <a href="https://www.npmjs.com/package/@traceora/react"><img src="https://img.shields.io/npm/v/@traceora/react.svg?style=flat-square&color=099268&label=react" alt="react version" /></a>&ensp;
    <a href="https://www.npmjs.com/package/@traceora/next"><img src="https://img.shields.io/npm/v/@traceora/next.svg?style=flat-square&color=099268&label=next" alt="next version" /></a>&ensp;
    <a href="https://github.com/zuhaib-dev/traceora/blob/main/LICENSE"><img src="https://img.shields.io/github/license/zuhaib-dev/traceora?style=flat-square&color=099268" alt="license" /></a>
  </p>
  <br/>
</div>

<p align="center">
  <a href="./traceora-showcase.mp4">
    <img src="./traceora-showcase.jpg" alt="Traceora — Full-Stack DevTools Showcase" width="720" />
  </a>
</p>

> **See what your app is doing.** Traceora records browser and backend events in a bounded local timeline. Pass a trace handle to `trace.fetch()` when you want an interaction and its request to share a trace ID.

---

## ✨ Features

|     | Feature                          | Description                                                                                              |
| --- | -------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 🪄  | **One-Click IDE Jump**           | Open a local source frame in a detected or chosen editor during Vite development.                        |
| 🛑  | **Live Network Mocking**         | Set an HTTP status and JSON response for a fetch method and path.                                        |
| 🔗  | **Trace propagation**            | A trace handle can carry its ID through `trace.fetch()` into an instrumented backend request.            |
| 🧰  | **Portable bug reports**         | Export a versioned, sanitized diagnostic report and reopen it locally or attach it to CI.                |
| 🧪  | **Playwright diagnostics**       | Attach the browser timeline to failed and flaky Playwright tests.                                        |
| 📊  | **Actionable performance clues** | Correlate render, network, and database timings with evidence-linked suggestions.                        |
| 🔌  | **OpenTelemetry bridge**         | Convert Traceora events to spans or load OTLP-style spans into the local timeline.                       |
| ⚡  | **Component instrumentation**    | The Vite plugin instruments named function components written as declarations or block-bodied functions. |
| 🌐  | **Browser diagnostics**          | Capture network timing, errors, route changes, and component lifecycle events in the local DevTools.     |

---

## 📦 Ecosystem

| Package                                           | Latest                                                                                                                                           | What it does                                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| [`@traceora/core`](./packages/core)               | [![npm](https://img.shields.io/npm/v/@traceora/core?style=flat-square&color=099268)](https://www.npmjs.com/package/@traceora/core)               | Framework-agnostic event engine — network interception, error catching, in-memory store.                    |
| [`@traceora/react`](./packages/react)             | [![npm](https://img.shields.io/npm/v/@traceora/react?style=flat-square&color=099268)](https://www.npmjs.com/package/@traceora/react)             | React bindings — context providers, error boundaries, floating DevTools timeline.                           |
| [`@traceora/next`](./packages/next)               | [![npm](https://img.shields.io/npm/v/@traceora/next?style=flat-square&color=099268)](https://www.npmjs.com/package/@traceora/next)               | Next.js App Router — client diagnostics, Route Handler correlation, and server-local Server Action capture. |
| [`@traceora/vite-plugin`](./packages/vite-plugin) | [![npm](https://img.shields.io/npm/v/@traceora/vite-plugin?style=flat-square&color=099268)](https://www.npmjs.com/package/@traceora/vite-plugin) | Babel compiler plugin — instruments named function components with block bodies.                            |
| [`@traceora/express`](./packages/express)         | [![npm](https://img.shields.io/npm/v/@traceora/express?style=flat-square&color=099268)](https://www.npmjs.com/package/@traceora/express)         | Express middleware — injects backend events into the frontend timeline via headers.                         |
| [`@traceora/node`](./packages/node)               | [![npm](https://img.shields.io/npm/v/@traceora/node?style=flat-square&color=099268)](https://www.npmjs.com/package/@traceora/node)               | Shared backend core — `AsyncLocalStorage`, Prisma extension, Mongoose plugin.                               |
| [`@traceora/playwright`](./packages/playwright)   | [npm](https://www.npmjs.com/package/@traceora/playwright)                                                                                        | Attach sanitized Traceora reports to failed Playwright tests.                                               |

---

## 🚀 Quick Start

Pick your stack and get full runtime intelligence in under 2 minutes.

<details open>
<summary><h3>React + Vite</h3></summary>

**1 — Install**

```bash
npm install @traceora/core @traceora/react @traceora/vite-plugin
```

**2 — Add the Vite plugin** (`vite.config.ts`)

> Place `traceoraPlugin()` **before** the React plugin so it transforms code first.

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { traceoraPlugin } from "@traceora/vite-plugin";

export default defineConfig({
  plugins: [traceoraPlugin(), react()],
});
```

**3 — Wrap your app** (`main.tsx`)

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { TraceoraProvider, TraceoraErrorBoundary } from "@traceora/react";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TraceoraProvider config={{ devtools: true, storageKey: "my-app" }}>
      <TraceoraErrorBoundary>
        <App />
      </TraceoraErrorBoundary>
    </TraceoraProvider>
  </StrictMode>,
);
```

Mount the provider above the router. The panel remembers its layout and up to 200 recent summaries per tab. Turn off **Preserve log** or set `persistHistory: false` to disable saved history. See [React options](./packages/react/README.md) and [editor selection](./packages/vite-plugin/README.md). Instrumentation runs in development by default. The event buffer keeps the latest 1,000 events; request bodies and headers are not captured unless enabled explicitly.

</details>

<details>
<summary><h3>Next.js (App Router)</h3></summary>

**1 — Install**

```bash
npm install @traceora/next
```

**2 — Wrap your layout** (`app/layout.tsx`)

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

**3 — Trace Route Handlers**

```ts
// app/api/users/route.ts
import { withTraceora, emitTraceEvent } from "@traceora/next";

export const GET = withTraceora(async () => {
  emitTraceEvent({
    type: "STATE_CHANGE",
    source: "DB",
    metadata: { query: "SELECT * FROM users" },
  });
  return Response.json({ users: [] });
});
```

Server Actions can be wrapped with `traceAction`; their events stay server-local unless you pass an `onTrace` callback. They are not automatically merged into the browser timeline.

→ See the full [Next.js integration guide](./packages/next/README.md).

</details>

<details>
<summary><h3>Express Backend</h3></summary>

**1 — Install**

```bash
npm install @traceora/express express cors
```

Start Express with `NODE_ENV=development` on a trusted local server. Set `allowedTracingOrigins` on the React provider for cross-origin API requests.

**2 — Add middleware** (before your routes)

```ts
import express from "express";
import cors from "cors";
import { traceora, emitTraceEvent } from "@traceora/express";

const app = express();

app.use(
  cors({
    origin: "http://localhost:5173",
    exposedHeaders: ["X-Traceora-Events"],
  }),
);
app.use(traceora());

app.get("/api/users", (req, res) => {
  emitTraceEvent({
    type: "STATE_CHANGE",
    source: "MySQL",
    metadata: { query: "SELECT * FROM users WHERE active = 1" },
  });
  res.json({ ok: true });
});
```

→ See the full [Express integration guide](./packages/express/README.md).

</details>

---

## 🧰 Debug reports, state and OpenTelemetry

The DevTools export creates a versioned, sanitized report. Use **Open report** to inspect it offline. Capture store transitions with `instrumentStore()` and redact application-specific paths. For server or CI pipelines, `attachOpenTelemetryExporter()` converts events to OTel-style span data, while `fromOpenTelemetrySpans()` imports spans into Traceora's event model.

```ts
import { instrumentStore, attachOpenTelemetryExporter } from "@traceora/core";

const stopStoreTracing = instrumentStore(store, emitter, {
  name: "app-store",
  redactPaths: ["auth.token", "profile.email"],
});

const otel = attachOpenTelemetryExporter(
  emitter,
  (spans) => myOtelSink(spans),
  {
    batchSize: 50,
    onError: console.error,
  },
);
// Call stopStoreTracing() and await otel.dispose() when your runtime shuts down.
```

See [`@traceora/playwright`](./packages/playwright/README.md) for attaching reports to test failures. Performance suggestions use visible timing thresholds and link to captured events; they are investigation clues, not automatic diagnoses.

## 🛠️ Tech Stack

| Technology          | Role                                                           |
| ------------------- | -------------------------------------------------------------- |
| **TypeScript**      | TypeScript APIs with typed public interfaces.                  |
| **React 18**        | Deep lifecycle bindings & DevTools UI.                         |
| **Vite + tsup**     | Blazing fast ESM / CJS dual-format bundling.                   |
| **Babel**           | AST-based instrumentation for supported React component forms. |
| **pnpm Workspaces** | Lightning-fast monorepo management.                            |

---

## 🤝 Contributing

We love contributions! See the full [Contributing Guide](./CONTRIBUTING.md) to get started, or jump straight in:

```bash
git clone https://github.com/zuhaib-dev/traceora.git && cd traceora
pnpm install
pnpm dev          # Build all packages in watch mode

# In another terminal
pnpm --filter express-server dev
# In a third terminal
pnpm --filter react-vite dev
```

---

## 📄 License

MIT © [Zuhaib Rashid](https://zuhaibrashid.com)

---

<div align="center">
  <br/>
  <a href="https://zuhaibrashid.com"><img src="https://zuhaib-portfolio-tau.vercel.app/_next/image?url=%2FprofilePic.webp&w=256&q=75" alt="Zuhaib Rashid" width="80" height="80" style="border-radius: 50%; border: 3px solid #099268;" /></a>
  <br/><br/>
  <strong>Built by <a href="https://zuhaibrashid.com">Zuhaib Rashid</a></strong>
  <br/>
  <sub>Full-Stack Engineer · MERN & Next.js · Scalable Web Apps · Generative AI</sub>
  <br/><br/>
  <a href="https://github.com/zuhaib-dev">GitHub</a>&ensp;·&ensp;
  <a href="https://x.com/xuhaib_x9">Twitter</a>&ensp;·&ensp;
  <a href="https://www.linkedin.com/in/zuhaib-rashid-661345318/">LinkedIn</a>
  <br/><br/>
</div>
