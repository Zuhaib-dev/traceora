# Phase 9 · Local onboarding CLI

Use Node 22.13+ from a built Traceora checkout. In an installed app use `npx traceora`. For mixed applications select `--framework react`, `--framework express` or `--framework next`. These commands run local scripts. The published 0.5.2 packages do not include the CLI. No assistant settings, package manifests, lockfiles or remote tools are changed.

## Try the existing playground

From the repository root, with workspace dependencies installed, run the following.

```sh
pnpm build
pnpm traceora status examples/react-vite
pnpm traceora doctor examples/react-vite
pnpm --filter express-server dev
```

In a second terminal run `pnpm --filter react-vite dev`. Open the local address, choose **Load users**, open Traceora and select **Network**. Inspect the HTTP 200 request. Try **Checkout** for a failed trace. The example already has a manual integration and Vite deduplicates React. A linked-package warning describes Node resolution before Vite applies its configuration.

## Set up an app

Point the CLI at the exact app package, not the root of a monorepo. Check the proposed source changes before applying them. Previews print changed lines, so avoid sharing output that contains private application code.

```sh
pnpm traceora status ../my-app
pnpm traceora setup ../my-app
pnpm traceora setup ../my-app --apply
pnpm traceora doctor ../my-app
```

The relevant Traceora dependency must be declared and installed in the target app before setup can write. For these v1 development features, use the locally built workspace packages. The CLI never installs dependencies. If linked React copies differ, configure Vite with `resolve: { dedupe: ["react", "react-dom"] }` before starting your app.

| App             | Package             | Supported edit                                                                                                                             |
| --------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| React           | `@traceora/react`   | Wrap JSX in one top-level `createRoot(...).render(...)` or a named root in a conventional main or index JSX/TSX file.                      |
| Next App Router | `@traceora/next`    | Wrap direct `{children}` inside the root layout body using the client provider.                                                            |
| Express         | `@traceora/express` | Insert middleware after a standalone top-level app declaration using the default ES module import. Set `NODE_ENV=development` for tracing. |

React setup enables the development panel and automatic interaction tracking. It leaves request and response body capture off. Vite editor integration, server routes, [store subscriptions](./phase-7.md), [collector pairing](./phase-3.md) and [MCP access](./phase-8.md) remain separate opt-ins. Doctor checks local resolution and entry structure. Verify actual runtime behavior in your app.

## Remove or roll back

```sh
pnpm traceora remove ../my-app
pnpm traceora rollback ../my-app --apply
```

Removal and rollback are the same inverse operation for the single managed edit. Either command previews changes unless given `--apply`. The CLI removes only its own marked import and wrapper or middleware. It checks that regenerating the setup would reproduce the current file, preserving unrelated changes. Repeated setup and removal are safe. If a formatter or manual edit changed the managed syntax, review it manually. Ambiguous projects, unsupported syntax, linked entries and modified markers are intentionally left alone.

Run `pnpm test:cli` for filesystem fixtures. The Chromium suite also applies setup to a temporary React app, verifies a first trace and restores the exact original entry.
