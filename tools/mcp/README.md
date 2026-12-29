# @traceora/mcp

[![@traceora/mcp on npm](https://img.shields.io/npm/v/@traceora/mcp?logo=npm&color=cb3837)](https://www.npmjs.com/package/@traceora/mcp) [![@traceora/mcp monthly downloads](https://img.shields.io/npm/dm/@traceora/mcp?label=downloads%2Fmonth&color=007d76)](https://www.npmjs.com/package/@traceora/mcp) [![MIT license](https://img.shields.io/npm/l/@traceora/mcp?color=6355b5)](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE)

Give an assistant read-only access to one reviewed report or one paired development session over stdio.

**v1.0.0** · Node 22.13+ · [Setup guide](https://github.com/zuhaib-dev/traceora/blob/main/docs/phase-10.5.md) · [Tool reference](https://github.com/zuhaib-dev/traceora/blob/main/docs/phase-8.md)

## Install from npm

Install in your project with Node 22.13 or newer. Keep the installation in place while the client is configured. The CLI includes the server. Installing both exposes the standalone binaries.

```sh
npm install -D @traceora/mcp @traceora/cli
```

[Package guide](https://traceora-web.vercel.app/docs/mcp) · [MCP tools](https://traceora-web.vercel.app/docs/tools)

## Try a saved checkout

```sh
npx traceora mcp setup --demo
```

Restart the client. Ask it to call `traceora_status`, then `traceora_issues`. The checkout contains five events and a failed POST. Use `traceora_trace` with the returned ID to inspect individual steps.

## Configure a stdio client manually

When the binaries are on PATH, use one of these launch commands. The client owns stdin and stdout.

| Source           | Command                                         |
| ---------------- | ----------------------------------------------- |
| Reviewed JSON    | `traceora-mcp --report /absolute/reviewed.json` |
| Paired collector | `traceora-mcp --connect /absolute/project`      |

For live traces, start `traceora-collector` in the same project on macOS or Linux and pair the browser. Ask for `traceora_status`. Enter `approve CODE` in the collector within two minutes. Use `revoke-mcp` to stop all readers. Grants expire after 30 minutes.

## What leaves the app?

Tools expose structural events, IDs and findings. Raw bodies, SQL, state values and free-text errors are excluded. Never use secrets as IDs. A cloud client may forward summaries to its provider. Revocation stops future reads. Stop the server to discard an open report.
