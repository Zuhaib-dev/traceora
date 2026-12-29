# @traceora/express

[![@traceora/express on npm](https://img.shields.io/npm/v/@traceora/express?logo=npm&color=cb3837)](https://www.npmjs.com/package/@traceora/express) [![@traceora/express monthly downloads](https://img.shields.io/npm/dm/@traceora/express?label=downloads%2Fmonth&color=007d76)](https://www.npmjs.com/package/@traceora/express) [![MIT license](https://img.shields.io/npm/l/@traceora/express?color=6355b5)](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE)

Trace one browser request through Express. Events recorded before the response headers are sent can travel back to the same browser.

[Package guide](https://traceora-web.vercel.app/docs/express) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/express) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

**v1.0.0** · [Install](#install-from-npm) · [Register middleware before routes](#register-middleware-before-routes) · [Verify the round trip](#verify-the-round-trip) · [Verify setup](#verify-setup)

## Install from npm

Install the middleware alongside Express in your server package.

```bash
npm install @traceora/express
```

## Usage

### Register middleware before routes

Emit events inside the request handler while the trace context is active. Keep event names free of personal data.

**server.ts**

```ts
import express from "express";
import { traceora, emitTraceEvent } from "@traceora/express";

const app = express();
app.use(traceora());

app.get("/api/users", (_req, res) => {
  emitTraceEvent({ type: "STATE_CHANGE", source: "Users API" });
  res.json([{ id: 1 }]);
});

app.listen(4000);
```

> Emit before sending the first headers. The response can carry up to 6,000 bytes of serialized events.

### Connect a separate API origin

For a Vite frontend on port 5173, call `trace.fetch("http://localhost:4000/api/users")` and add the API origin to the browser provider. Configure CORS on the server separately.

**Browser provider**

```tsx
<TraceoraProvider config={{ allowedTracingOrigins: ["http://localhost:4000"] }}>
  {children}
</TraceoraProvider>
```

| Name                            | Details                                                             |
| ------------------------------- | ------------------------------------------------------------------- |
| `Access-Control-Allow-Origin`   | http://localhost:5173                                               |
| `Access-Control-Allow-Headers`  | Include X-Traceora-TraceId and the other headers your request uses. |
| `Access-Control-Expose-Headers` | Include X-Traceora-Events so browser code can read the response.    |

> Use exact trusted origins. When network instrumentation is connected, trace.fetch respects the provider rules.

### Verify the round trip

Run the server with NODE_ENV=development. Call /api/users with trace.fetch from the quickstart. Inspect the request and response headers in the browser Network tab.

| Name                 | Details                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| `X-Traceora-TraceId` | The request carries an ID of 1–128 letters, digits, underscores or hyphens.                      |
| `X-Traceora-Events`  | The response includes events emitted while handling that ID. Look for Users API in the timeline. |

> The server defaults to development only. Set enabled explicitly in a test environment. The optional allowedOrigins list checks requests with an Origin header and does not replace authentication or CORS.

### Server options

For a dedicated test server, pass `traceora({ enabled: true, allowedOrigins: ["http://localhost:5173"] })`. Origin checks apply when an Origin header is present. Keep this behind your own access controls.

Call `getTraceoraContext()` to read the current request context. Calls to `emitTraceEvent` outside a trace have no effect. For database timings, use the re-exported `traceoraPrismaExtension` or `traceoraMongoosePlugin`. See the [database setup](https://traceora-web.vercel.app/docs/node) and [React client](https://traceora-web.vercel.app/docs/react).

## Using v1

To capture work that finishes after headers, pass a development-only `producer` from `createNodeProducer(projectDirectory)` to the middleware. Enable `propagateRequestId` on the paired browser. See [live MCP](https://traceora-web.vercel.app/docs/mcp) for pairing.

## Verify setup

Look for **Users API** under the browser request. If the trace header arrived but the response has no events, check the middleware order and whether the handler already sent headers.

Pair with [`@traceora/node`](https://traceora-web.vercel.app/docs/node) for request context and database timings.

[Troubleshooting](https://traceora-web.vercel.app/docs/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
