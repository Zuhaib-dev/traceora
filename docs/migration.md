# Upgrade to Traceora v1.0.0

Keep your previous lockfile and a reviewed format 1 report. Upgrade the packages already used in each app together. For a React client with Vite, run the following in the app directory.

```sh
npm install @traceora/core@1.0.0 @traceora/react@1.0.0
npm install -D @traceora/vite-plugin@1.0.0
```

The CLI and MCP server are optional. Keep explicit trace calls and enable automatic tracing only after verifying the existing workflow.

## Save a baseline

1. Record your current package versions and keep your manifest and lockfile together. Note the location of your provider, your tracing origin allowlist and your storage key.
2. Reproduce one successful request and one handled failure. Record the method, HTTP status and which application state changed. Save a reviewed JSON report without real customer data.
3. Use a separate checkout with Node 22.13+ and pnpm 12.6.0. Build with `pnpm install --frozen-lockfile` followed by `pnpm build`. Start the [playground](../examples/react-vite/README.md).

## Check each change independently

| Area             | Baseline                                            | v1 check                                                                                                                          |
| ---------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Request identity | Keep explicit `trace.fetch` calls.                  | Compare **Checkout** with **Auto checkout**. Enable `autoTrace` only when ready. Retain explicit handles across async boundaries. |
| History          | Keep a unique `storageKey` per app.                 | Navigate and return. At most 200 recent summaries are restored per tab. Imported reports stay separate.                           |
| Reports          | Keep the original format 1 JSON.                    | Choose **Open report**, verify the failed request and then **Go live**. Markdown is for sharing only.                             |
| Network          | Keep request and response capture off.              | Test mock and replay controls with synthetic data. Replay can repeat a real write.                                                |
| State            | Keep existing middleware in place initially.        | Try one [subscription](./phase-7.md) at a time. Avoid two observers on the same store. Dispose subscriptions on teardown.         |
| Server           | Keep header propagation limited to trusted origins. | Confirm simultaneous requests stay separate. Test the [collector](./phase-3.md) only when you need late server events.            |
| Assistant        | Start with the [saved demo](./phase-10.5.md).       | Approve a live reader for one project, retrieve a trace, then verify that revocation stops further reads.                         |

Stop the evaluation if another project’s events appear, unrelated work is attributed to a request, or production behavior changes. Use the [private reporting channels](../SECURITY.md) for sensitive findings.

## Roll back

1. Enter `revoke-mcp` and then `quit` in the collector. Stop the assistant if it has a report open.
2. Remove the registration from the original directory before moving the checkout. For example, run `npx traceora mcp remove --client codex --demo`, review and confirm. Omit `--demo` for a live reader or repeat the original `--report` path. Restart the client.
3. If you applied a managed source edit, preview `npx traceora rollback` and review it before repeating with `--apply`. Remove any manually added subscriptions, bridge and producer separately.
4. Restore the previous manifest and lockfile if changed. Reinstall with the original package manager, restart the app and repeat both baseline requests. A standalone playground trial requires no changes to your existing app.
