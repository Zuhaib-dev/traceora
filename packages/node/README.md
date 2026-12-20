# @traceora/node

Collect events across async calls and measure Prisma or Mongoose operations inside a request.

[Package guide](https://traceora-web.vercel.app/docs/node) · [Source preview](https://traceora-web.vercel.app/docs/preview/node) · [GitHub](https://github.com/zuhaib-dev/traceora/tree/main/packages/node) · [Report an issue](https://github.com/zuhaib-dev/traceora/issues)

## Install from npm

Install in the Node.js server workspace. Use the same version as the Express or Next.js adapter.

```bash
npm install @traceora/node@0.5.0
```

**v0.5.0** · Use `emitTraceEvent()` inside an Express or Next.js trace. The optional Prisma and Mongoose examples below work with both versions. [Follow the published guide](https://traceora-web.vercel.app/docs/node).

## Work with v0.5.1 from source

The examples below target the unpublished workspace. [Build it locally](https://traceora-web.vercel.app/docs/preview#install) with `pnpm install --frozen-lockfile` and `pnpm build` at the repository root. Use the workspace packages when trying these examples.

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

See the [Express middleware](https://traceora-web.vercel.app/docs/preview/express) or [Next.js integration](https://traceora-web.vercel.app/docs/preview/next).

[Troubleshooting](https://traceora-web.vercel.app/docs/preview/troubleshooting) · [Version guide](https://traceora-web.vercel.app/docs/releases) · [MIT license](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE) © [Zuhaib Rashid](https://zuhaibrashid.com)
