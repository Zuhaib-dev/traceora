# @traceora/node

[![@traceora/node on npm](https://img.shields.io/npm/v/@traceora/node?logo=npm&color=cb3837)](https://www.npmjs.com/package/@traceora/node) [![@traceora/node monthly downloads](https://img.shields.io/npm/dm/@traceora/node?label=downloads%2Fmonth&color=007d76)](https://www.npmjs.com/package/@traceora/node) [![MIT license](https://img.shields.io/npm/l/@traceora/node?color=6355b5)](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE)

Measure which database operation ran during a specific request, even when multiple handlers are awaiting work at the same time.

[Package guide](https://traceora-web.vercel.app/docs/node) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/node) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

**v1.0.0** · [Install](#install-from-npm) · [Read the active context](#read-the-active-context) · [Trace boundaries](#trace-boundaries) · [Verify setup](#verify-setup)

## Install from npm

Install in the Node.js server workspace. Use the same version as the Express or Next.js adapter.

```bash
npm install @traceora/node
```

## Usage

### Read the active context

Call this helper from a traced route. Express and Next.js create the AsyncLocalStorage context for you. Outside it, getTraceoraContext returns undefined and emitTraceEvent does nothing.

**users.ts**

```ts
import { emitTraceEvent, getTraceoraContext } from "@traceora/node";

export function usersLoaded(count: number) {
  emitTraceEvent({
    type: "STATE_CHANGE",
    source: "Users loaded",
    metadata: { count },
  });
  return getTraceoraContext()?.traceId;
}
```

### Measure Prisma queries

With Prisma Client 5, extend the client once and use the extended instance in your handlers. Query arguments are excluded by default.

**db.ts**

```ts
import { PrismaClient } from "@prisma/client";
import { traceoraPrismaExtension } from "@traceora/node";

export const prisma = new PrismaClient().$extends(traceoraPrismaExtension());
```

### Measure Mongoose queries

On Mongoose 8, register the plugin before model compilation. Run a query inside a traced handler and check for DATABASE_QUERY with a duration.

**user.ts**

```ts
import { Schema, model } from "mongoose";
import { traceoraMongoosePlugin } from "@traceora/node";

const schema = new Schema({ name: String });
schema.plugin(traceoraMongoosePlugin);
export const User = model("User", schema);
```

> Leave captureQueryArgs off when working with real data. Raw arguments and database errors may contain sensitive values.

### Trace boundaries

The context stores the latest 100 events. The default `serializeTraceEvents` header budget is 6,000 bytes. Keep event metadata small and exclude sensitive fields. If a query is missing, confirm the extended client or schema is used inside the active request before the response is sent.

See the [Express middleware](https://traceora-web.vercel.app/docs/express) or [Next.js integration](https://traceora-web.vercel.app/docs/next).

## Using v1

For late server work, create a single `createNodeProducer(projectDirectory)` and pass it as the development adapter’s `producer`. Use the same project path as the [local collector](https://traceora-web.vercel.app/docs/mcp). Pair the browser before issuing requests.

## Verify setup

Call `usersLoaded(1)` from a traced handler. Compare its returned ID with the incoming trace ID. An undefined result means the helper ran outside an active context.

Pair with [`@traceora/express`](https://traceora-web.vercel.app/docs/express) for middleware that creates the request context.

[Troubleshooting](https://traceora-web.vercel.app/docs/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
