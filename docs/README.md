# Traceora documentation

[Quickstart for npm v0.5.0](https://traceora-web.vercel.app/docs) · [Source preview v0.5.1](https://traceora-web.vercel.app/docs/preview) · [Local playground](../examples/react-vite/README.md)

## Choose a guide

| Goal                                                                                                      | Workspace documentation                                    | Published guide                                                 |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------- |
| Create traces, collect events and instrument browser requests without a UI framework.                     | [@traceora/core](../packages/core/README.md)               | [Core](https://traceora-web.vercel.app/docs/core)               |
| Capture component activity, browser errors and network requests with a single provider in React 18 or 19. | [@traceora/react](../packages/react/README.md)             | [React](https://traceora-web.vercel.app/docs/react)             |
| Add React lifecycle events and jump from an error frame to the source file in your editor.                | [@traceora/vite-plugin](../packages/vite-plugin/README.md) | [Vite plugin](https://traceora-web.vercel.app/docs/vite-plugin) |
| Send events from Express 4 or 5 back to the browser that made the request.                                | [@traceora/express](../packages/express/README.md)         | [Express](https://traceora-web.vercel.app/docs/express)         |
| Collect events across async calls and measure Prisma or Mongoose operations inside a request.             | [@traceora/node](../packages/node/README.md)               | [Node.js](https://traceora-web.vercel.app/docs/node)            |
| Connect App Router navigation, Route Handlers and server work using the Node.js runtime.                  | [@traceora/next](../packages/next/README.md)               | [Next.js](https://traceora-web.vercel.app/docs/next)            |
| Attach a JSON timeline to unexpected Playwright results and reopen the report in Traceora DevTools.       | [@traceora/playwright](../packages/playwright/README.md)   | [Playwright](https://traceora-web.vercel.app/docs/playwright)   |

## How a click reaches the server

1. The React provider owns a bounded store and connects browser instrumentation. `useTrace()` starts an interaction. The returned handle keeps the same ID across async calls.
2. Call `trace.fetch()` to carry `X-Traceora-TraceId` to a trusted endpoint. Unrelated browser events may have separate IDs. Use exact origins and configure CORS for a separate API.
3. The Express middleware or Next.js Route Handler wrapper starts a Node.js request context. Emit custom events or run an instrumented Prisma or Mongoose query inside it.
4. The server returns `X-Traceora-Events` with the response. Events emitted after header commit cannot be included. Standalone Server Actions expose events through their server callback.
5. The browser appends the returned events. In the preview, inspect a group in [DevTools](https://traceora-web.vercel.app/docs/preview/devtools), compare [state snapshots](https://traceora-web.vercel.app/docs/preview/state) or check [performance and OpenTelemetry](https://traceora-web.vercel.app/docs/preview/performance).

## Privacy and retention

The preview stores at most 200 recent summaries per tab in session storage by default. Use `persistHistory: false` for memory-only events. Store names, paths and error text may identify users. Keep payload capture off for real data and review [reports](https://traceora-web.vercel.app/docs/reports) before sharing. Traceora has no hosted collector. Configure your own sink to export spans.

## Work on the documentation

The website runs from [apps/web](../apps/web). Use Node.js 22 and pnpm 12.6.0 from the workspace root.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm --filter @traceora/web dev
```

- Edit [catalog.ts](../apps/web/app/docs/catalog.ts) for page titles, copy, snippets and guide order. The same catalog generates navigation, the on-demand search indexes and public sitemap entries.
- Check both `/docs` and `/docs/preview`. Source versions come from package manifests. Set `published` in [releases.ts](../apps/web/app/docs/releases.ts) only after verifying the registry versions for all seven packages. Promote the relevant preview examples, update the version notes and READMEs, and remove outdated workarounds together.
- When adding a package, update the release list, the package guide, its npm homepage and the [root package table](../README.md#packages).
- Run the production checks below. Chromium is needed for browser tests.

```sh
pnpm exec playwright install chromium
pnpm --filter @traceora/web build
pnpm test:web
pnpm check:packages
```

See [Contributing](../CONTRIBUTING.md) for workspace tests and [Security](../SECURITY.md) for private reports.
