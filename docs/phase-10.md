# Phase 10 · Release candidate checks

Use 0.5.2 as the compatibility baseline for v1.0.0. The checks below build local tarballs without changing versions, publishing packages or starting a hosted service. Hold the release for a failed required job, cross-project disclosure, incorrect confirmed link or regression in the host app.

## Reproduce from the repository root

Use the workspace pnpm version and Node 22 or 24 for the CI matrix. Stop any playground servers first. The first dependency resolution and browser installation need network access.

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm build
pnpm test
pnpm check:packages
pnpm check:tools
TRACEORA_PEERS=floor pnpm check:install
TRACEORA_PEERS=modern pnpm check:install
pnpm test:mcp
pnpm test:cli
pnpm test:load
pnpm bench:core
pnpm --filter react-vite build
unset TRACEORA_CHROMIUM
pnpm exec playwright install chromium firefox webkit
TRACEORA_CROSS_BROWSER=1 pnpm test:e2e
pnpm --filter @traceora/web build
pnpm test:web
```

With Codex CLI on PATH, run `pnpm test:codex` and `pnpm test:consumer` after building. The consumer test packs all nine packages, installs them with npm in a temporary app and uses a temporary Codex home. Reserve loopback ports 19452–19454. It checks live pairing, HTTP 422, redaction and revocation, then runs production Vite and Next.js builds. No model request is required.

For a quick Chromium run, use `pnpm test:e2e` after building the example. The full matrix adds Firefox and WebKit for report review, clearing paused history and production behavior. Chromium also runs axe on the DevTools subtree and measures search. Include manual screen reader testing before claiming accessibility conformance.

## Local evidence

The macOS run used Node 26.5.1. CI pairs the older consumer with Node 22 and the newer one with Node 24 on Linux. Recheck the logged resolutions each run because some peer ranges float.

| Consumer | React  | Vite   | Next.js | Express |
| -------- | ------ | ------ | ------- | ------- |
| floor    | 18.3.1 | 5.4.21 | 13.5.11 | 4.22.3  |
| modern   | 19.3.0 | 8.3.1  | 16.3.3  | 5.3.0   |

- **Install** — Each temporary project resolves all seven packages from local archives. A cache warmup precedes a frozen offline install into a separate modules directory. Checks cover ESM and CommonJS, React server rendering, overlapping Express requests across header commit, Next route handlers and operation without optional database clients.
- **Migration** — Run the 0.5.2 consumer and reopen its checkout JSON. Verify HTTP 400, review redactions through a JSON → Markdown → JSON round trip, then return to live events. Format 1 session restore keeps the latest 200 summaries. Save a reviewed report before testing rollback. Follow the [CLI rollback guide](./phase-9.md#remove-or-roll-back), restore the app's original dependencies and lockfile, then restart its dev server.
- **Offline** — Browser tests abort routed requests during report review. The [MCP tests](./phase-8.md) reject fetch and TCP connections from the server process while allowing local collector IPC. These checks exercise specific code paths without changing system network settings.
- **Load** — Twelve rounds of 12,000 events each retain 10,000, account for 2,000 evictions and verify cleared indexes. Post-GC heap growth was 21,000 bytes after warmup against an 8 MiB limit. At 10,000 events, Chromium search took 33.6 ms at p95 from input to the second frame across 20 measured samples. Timing is informational.
- **Production** — The minimal Vite entry grew from 67,672 to 83,267 gzip bytes with the provider (+15,595). Track this cost separately from the lazy panel. The browser test checks for panel downloads, Traceora session storage and outgoing trace headers during a successful request.

## Before stable

Chromium and WebKit passed locally. Firefox could not initialize its profile on this Mac. Require the Linux Firefox run and both Node jobs before sign-off. The packed checks establish peer resolution and selected runtime paths. The production Next.js 16 App Router test covers hydration and an API request. Intermediate Next and Vite majors, real Prisma and Mongoose databases and Windows collector behavior still need separate verification. Keep these combinations out of new support claims until exercised.

## Release order

After CI and release approval, use the pnpm-packed archives so workspace references resolve to published versions. Publish core first, then node and react, then express, next, playwright and vite-plugin. Publish mcp before cli. Verify the latest tag and README for each package. Run `pnpm sync:release` after all nine are available. Deploy the v1 site once its install commands work against the registry.
