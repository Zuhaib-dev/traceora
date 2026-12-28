# Local connected mode

These instructions use the development workspace on macOS or Linux with Node 22.13+ and pnpm. They do not apply to the published 0.5.2 packages. Standard mode still works independently. Connected mode requires a Unix socket and a trusted local app. Windows users can keep using standard mode.

## Try the checkout

Open three terminals in the repository root. In the first, build the local packages and explicitly start the collector.

```sh
pnpm build
pnpm collector
```

In the second, start Express with the Node producer and the in-memory SQLite example.

```sh
TRACEORA_CONNECTED=1 pnpm --filter express-server dev
```

In the third, start Vite on the exact approved origin.

```sh
TRACEORA_ORIGIN=http://127.0.0.1:5198 VITE_TRACEORA_CONNECTED=1 pnpm --filter react-vite exec vite --host 127.0.0.1 --port 5198 --strictPort
```

Open [the playground](http://127.0.0.1:5198), open Traceora DevTools, select **Connect collector**, paste the single-use code from the first terminal and select **Pair**. Codes expire after two minutes. Enter `pair` in the collector terminal for a new code. Only one browser session can own a project. Pairing a new tab replaces the previous session and erases its collector history.

Choose **Auto checkout**. The HTTP 400 is intentional. The browser receives two server events through the response header. The collector also receives a SQLite query completed after headers. The current panel shows the local timeline and connection status. Late server events are available to the collector reader. Enter `status` in the first terminal for counts. Run `pnpm test:e2e` with the playground stopped to verify IDs, redaction, late delivery and restart behavior.

## Controls

- **Clear history** clears local storage and the browser queue. While paired, it also clears collector rows and advances the generation. Old deliveries cannot refill the new generation.
- **Disconnect** stops browser delivery and drops pending browser events. Existing collector data and late work on retained requests may remain. Reloading requires a fresh code.
- **Revoke** erases collector data, cancels grants and invalidates old readers. It leaves the local timeline intact. Enter `revoke` in the terminal to do this after disconnecting or when a browser control is unconfirmed.
- **Retrying** means the client is awaiting the bridge or a control acknowledgement. Delivery retries are bounded. A restart loses all collector data and requires new pairing. The panel reports missed work when a session is lost.
- Enter `quit` to stop the collector. It never starts automatically.

## Integration contract

Use the same canonical project directory, OS user and temporary directory for all processes. The collector stores summaries in memory for 30 minutes, up to 10,000 events or 16 MiB of serialized rows. Each delivery queue keeps at most 256 events or 512 KiB, removes oldest work first and attempts a batch up to six times. The wire protocol uses version 1, capability checks, independent writer acknowledgements and event IDs for deduplication across header and direct delivery. Use opaque, unique IDs.

- In Vite, pass `collectorBridge(projectDirectory, exactOrigin)` from `@traceora/node` as the `collector` option to `traceoraPlugin`. Use a loopback-only development server. The bridge accepts same-origin JSON POST requests for pairing, publishing, status, clear and revoke. It exposes no event reader.
- In React or core, opt into `connectedMode: true` and `propagateRequestId: true` in development. A standalone runtime exposes `runtime.session.connection` with pair, snapshot, subscribe, disconnect and revoke. Only future live events are eligible. Imported reports and restored tab history are never replayed.
- In Express or Next Route Handlers, pass `producer: createNodeProducer(projectDirectory)` alongside development-only enablement. Create the producer once for the app. Node connects through user-restricted IPC. The collector requires a matching browser request and trace before accepting server descendants. Keep application origin controls enabled. Request and trace IDs are correlation data only.
- For programmatic use, `startCollector(projectDirectory)` returns a controller with `issueCode()`, `read()`, `revoke()` and `close()`. Keep the controller and its reader token in the trusted owner process. Treat other processes under your OS account and scripts on the paired origin as trusted. The collector omits bodies, raw headers, SQL, stack data and arbitrary labels, even when local inspection enables them.

No cloud account, API key, AI provider or MCP server is involved.
