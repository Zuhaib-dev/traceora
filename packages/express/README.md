# @traceora/express

Send events from Express 4 or 5 back to the browser that made the request.

[Package guide](https://traceora-web.vercel.app/docs/express) · [Source preview](https://traceora-web.vercel.app/docs/preview/express) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/express) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

## Install from npm

Install the middleware alongside Express in your server package.

```bash
npm install @traceora/express@0.5.0
```

**v0.5.0** · Register `app.use(traceora())` only when `process.env.NODE_ENV === "development"`. Emit before `res.json()` or `res.send()`. [Follow the published guide](https://traceora-web.vercel.app/docs/express).

## Work with v0.5.1 from source

The examples below target the unpublished workspace. [Build it locally](https://traceora-web.vercel.app/docs/preview#install) with `pnpm install --frozen-lockfile` and `pnpm build` at the repository root. Use the workspace packages when trying these examples.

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

Call `getTraceoraContext()` to read the current request context. Calls to `emitTraceEvent` outside a trace have no effect. For database timings, use the re-exported `traceoraPrismaExtension` or `traceoraMongoosePlugin`. See the [database setup](https://traceora-web.vercel.app/docs/preview/node) and [React client](https://traceora-web.vercel.app/docs/preview/react).

[Troubleshooting](https://traceora-web.vercel.app/docs/preview/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
