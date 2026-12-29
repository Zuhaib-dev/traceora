# Phase 8 · Read-only local MCP

Start with [guided setup](./phase-10.5.md) for approval codes and client configuration. The manual transport options below remain available.

Build the development workspace with `pnpm build` after installing dependencies. No model, API key, network service or login is required. Run `pnpm test:mcp` to exercise real stdio discovery and calls with a local SDK client. Keep the client and model local for offline use. A cloud assistant may send results to its provider and charge for usage. Treat all evidence, including IDs, as untrusted data. Never put secrets in IDs.

## Start with a reviewed report

Configure a trusted stdio client to launch Node directly. Replace the absolute paths below. The server owns stdout, so don't run it through a shell wrapper that prints banners.

```json
{
  "mcpServers": {
    "traceora": {
      "command": "node",
      "args": [
        "/absolute/traceora/scripts/mcp.mjs",
        "--report",
        "/absolute/traceora/compatibility/0.5.2/checkout.json"
      ]
    }
  }
}
```

Only the file selected at launch is loaded, once, using the format 1 parser. The server does not offer tools for selecting paths, executing commands, opening source files, editing state, replaying traffic or changing permissions. Stop the subprocess to discard its in-memory copy.

## Read a paired session

1. Follow [connected mode](./phase-3.md) on macOS or Linux. Pair a browser before authorizing a reader.
2. In the collector terminal enter `mcp` to review the warning, then `grant-mcp`. Provide the resulting token as `TRACEORA_READER` to that client subprocess only. Never commit it, pass it as a tool argument or paste it into a chat.
3. Replace the report arguments with `--project` and the exact absolute directory used by the collector. Use the same user and temporary directory. Start a separate server for each project. No project discovery runs.
4. DevTools shows the number of issued grants on heartbeat. These are permissions, not a count of active clients. The collector allows eight grants for up to 30 minutes each. Enter `revoke-mcp` to invalidate them without stopping collection. Browser clear, revoke, re-pair and shutdown invalidate them too. Revocation cannot recall previously returned data.

## Tools

All names begin with `traceora_`. Start with `status` and `sessions`. Use `traces` for summaries, `trace` with `traceId` for event detail, `issues` for findings and evidence IDs, `compare` with `left` and `right` trace IDs, and `report_summary` for counts. Filter `activity` by `kind` (request, query, mutation, state, render, error, database), `adapter` (tanstack, redux, zustand) or `traceId`.

Pass the returned session and revision for consistent drill-down. A changed snapshot requires a fresh list. Lists default to 20 rows with a maximum of 100. Repeat the same filters with `cursor` set to `nextCursor` when truncated. Tool data is capped at 32 KiB. Findings flag evidence lists shortened to 100 IDs. The server uses the default insight rules on projected structural events. It never returns raw bodies, user labels, stack frames, SQL, state values or free-text errors.
