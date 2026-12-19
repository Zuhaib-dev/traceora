# Traceora playground

From the workspace root run `pnpm install --frozen-lockfile` and `pnpm build`. Start `pnpm --filter express-server dev` and `pnpm --filter react-vite dev` in separate terminals. Vite proxies the demo API to the loopback server on port 4000.

- **Load users** links the request to a simulated database query and a state change.
- **Checkout** returns HTTP 400 with a simulated backend error. Search the timeline for "Payment Processor".
- **Crash React** keeps the inspector available. Use **Try again** to recover.
- **Order history** navigates to a different URL to test tab persistence.
- **Mock** replaces the selected fetch method and path until removed or reloaded.

The example enables body capture for synthetic data. Keep it off for private data. Production builds disable tracing by default.
