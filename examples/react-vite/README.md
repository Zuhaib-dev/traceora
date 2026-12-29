# Traceora playground

Try Traceora with a React checkout and an Express API. See the [DevTools guide](https://traceora-web.vercel.app/docs/devtools) or [published npm instructions](https://traceora-web.vercel.app/docs).

## Start from the workspace root

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm --filter express-server dev
```

In another terminal, run `pnpm --filter react-vite dev`. Open the address Vite prints, then open the floating Traceora panel. Vite proxies the demo API to the loopback server on port 4000.

## Explore Traceora v1.0.0

Compare **Checkout** and **Auto checkout**, then use **Network** to search for `method:POST status:4xx`. Select the failed step and inspect its matching request. Open **Perf** to check the evidence for the finding. Choose **Render burst** to try a separate render diagnostic.

For live assistant access, start the [connected playground](../../docs/phase-3.md#try-the-checkout) instead of the standard servers above. Follow [MCP setup](../../docs/phase-10.5.md) to approve a reader. Reproduce the action after pairing.

## Try a trace

- **Load users** links the request to a simulated database query and a state change.
- **Checkout** returns HTTP 400 with a simulated backend error. Search the timeline for "Payment Processor".
- **Crash React** keeps the inspector available. Use **Try again** to recover.
- **Order history** navigates to a different URL to test tab persistence.
- **Mock** replaces the selected fetch method and path until removed or reloaded.

The example enables body capture for synthetic data. Keep it off for private data. Production builds disable tracing by default.
