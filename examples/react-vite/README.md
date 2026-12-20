# Traceora playground

Try the v0.5.1 source preview with a React checkout and an Express API. See the [DevTools guide](https://traceora-web.vercel.app/docs/preview/devtools) or [published npm instructions](https://traceora-web.vercel.app/docs).

## Start from the workspace root

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm --filter express-server dev
```

In another terminal, run `pnpm --filter react-vite dev`. Open the address Vite prints, then open the floating Traceora panel. Vite proxies the demo API to the loopback server on port 4000.

## Try a trace

- **Load users** links the request to a simulated database query and a state change.
- **Checkout** returns HTTP 400 with a simulated backend error. Search the timeline for "Payment Processor".
- **Crash React** keeps the inspector available. Use **Try again** to recover.
- **Order history** navigates to a different URL to test tab persistence.
- **Mock** replaces the selected fetch method and path until removed or reloaded.

The example enables body capture for synthetic data. Keep it off for private data. Production builds disable tracing by default.
