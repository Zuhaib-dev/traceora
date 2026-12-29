# Express checkout API

This local example uses synthetic users and an intentional checkout failure. Run commands from the workspace root with Node 22.13+ after `pnpm build`.

```sh
pnpm --filter express-server dev
```

Start the [React playground](../react-vite/README.md) in another terminal. Vite proxies requests to the loopback API on port 4000.

| Action                          | What to check                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| Load users                      | A GET to `/api/users` succeeds and the UI receives the result.                              |
| Checkout                        | A POST to `/api/checkout` returns HTTP 400. Inspect the server error on the same trace.     |
| Auto checkout in connected mode | The collector can receive a SQLite operation after response headers have already been sent. |

Follow the [connected mode instructions](../../docs/phase-3.md) to enable the producer and bridge together. Keep the example on loopback and use synthetic data only.
