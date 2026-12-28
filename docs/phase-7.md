# Phase 7 · Cache and store adapters

Use the existing core package and your own framework instances. The adapters subscribe to future changes and return idempotent cleanup functions. Use one subscription per client or store. In React, get the emitter from `useTraceora()` and install subscriptions in an effect with cleanup.

```ts
import {
  instrumentQueryClient,
  instrumentZustand,
  instrumentReduxToolkit,
  traceStoreWrite,
} from "@traceora/core";

const stopQuery = instrumentQueryClient(queryClient, emitter);
const stopCart = instrumentZustand(cartStore, emitter, {
  name: "Cart",
  select: (cart) => ({ quantity: cart.quantity }),
});
const stopRedux = instrumentReduxToolkit(reduxStore, emitter);

// On teardown
stopQuery();
stopCart();
stopRedux();
```

**Query cache** shows TanStack Query 5 query and mutation activity, retries, invalidations, writes and outcomes. Filter by the local cache ID to inspect a lifecycle. Raw query keys, variables, response data and error text are excluded. **Store changes** shows Zustand 5 and Redux Toolkit 2 changes. Values require a selector. Use `redactPaths` for additional fields within the projection. Snapshots stay local. The State tab includes both views. Existing middleware remains supported. Avoid combining it with subscriptions on the same store.

## Link an individual operation

Create a new handle for each operation. Pass its ID in the individual mutation's `meta.traceoraTraceId`. Use `trace.fetch` for the request. Wrap only the actual synchronous optimistic or rollback write.

```ts
const trace = emitter.startTrace("Update cart");
const key = ["cart"];
const previous = queryClient.getQueryData(key);
const mutation = queryClient.getMutationCache().build(queryClient, {
  meta: { traceoraTraceId: trace.traceId },
  mutationFn: async () => {
    const response = await trace.fetch("/api/cart", { method: "POST" });
    if (!response.ok) throw new Error("Update failed");
  },
  onMutate() {
    traceStoreWrite(emitter, trace, "optimistic", () =>
      queryClient.setQueryData(key, { quantity: 2 }),
    );
  },
  onError() {
    traceStoreWrite(emitter, trace, "rollback", () =>
      queryClient.setQueryData(key, previous),
    );
  },
});
await mutation.execute(undefined);
```

This example assumes a populated cart cache. Use the same write helper around a synchronous store update or dispatch. A component that receives the handle for a specific commit can call `useComponentTrace("Cart", props, trace)`. Omit the handle for unrelated renders. Links share the retained interaction root. No link is inferred from timing, a reused query key or proximity to a failed mutation. Cleanup and clear prevent stale associations.
