# @traceora/mcp

Give an assistant read-only access to one reviewed report or one paired development session over stdio.

**v1 development preview** · Node 22.13+ · [Setup guide](https://github.com/zuhaib-dev/traceora/blob/main/docs/phase-10.5.md) · [Tool reference](https://github.com/zuhaib-dev/traceora/blob/main/docs/phase-8.md)

## Try the bundled report

From a built Traceora checkout, run the wizard and approve the configuration only after checking the printed path.

```sh
pnpm traceora mcp setup --demo
```

Restart the client. Ask it to call `traceora_status`, then `traceora_issues`. The checkout contains five events and a failed POST. Use `traceora_trace` with the returned ID to inspect individual steps.

## Configure a stdio client manually

When the preview binaries are on PATH, use one of these launch commands. The client owns stdin and stdout.

| Source           | Command                                         |
| ---------------- | ----------------------------------------------- |
| Reviewed JSON    | `traceora-mcp --report /absolute/reviewed.json` |
| Paired collector | `traceora-mcp --connect /absolute/project`      |

For live traces, start `traceora-collector` in the same project on macOS or Linux and pair the browser. Ask for `traceora_status`. Enter `approve CODE` in the collector within two minutes. Use `revoke-mcp` to stop all readers. Grants expire after 30 minutes.

## What leaves the app?

Tools expose structural events, IDs and findings. Raw bodies, SQL, state values and free-text errors are excluded. Never use secrets as IDs. A cloud client may forward summaries to its provider. Revocation stops future reads. Stop the server to discard an open report.
