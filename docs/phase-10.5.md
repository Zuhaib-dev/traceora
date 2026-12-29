# Connect an assistant to Traceora

Use this development checkout with Node 22.13+ and pnpm. The new tools are local previews. The published 0.5.2 packages do not include them.

## Try a failed checkout in Codex

From the repository root, run the following once.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm traceora mcp setup
```

Choose **codex**, then **demo**. Check the target path and approve the change. Restart Codex, open a new conversation and ask:

> Use traceora-demo to call traceora_issues. Which request failed? Show the event IDs and distinguish observations from guesses.

Expect an HTTP 400 finding. This demo needs no browser, collector, API key or assistant subscription from Traceora. The configured client launches a local stdio server. A cloud assistant can send returned summaries to its provider and charge for model use.

For a noninteractive install, use `pnpm traceora mcp setup --client codex --demo --apply`. Omitting `--apply` asks for confirmation in a terminal and prints a preview in scripts. Inspect client detection hints with `pnpm traceora mcp list`. A settings directory or executable is only a hint.

| Client   | Target                                              | Scope                        |
| -------- | --------------------------------------------------- | ---------------------------- |
| codex    | `$CODEX_HOME/config.toml` or `~/.codex/config.toml` | User                         |
| cursor   | `.cursor/mcp.json`                                  | Project                      |
| claude   | `.mcp.json`                                         | Project                      |
| vscode   | `.vscode/mcp.json`                                  | Project                      |
| windsurf | `~/.codeium/windsurf/mcp_config.json`               | User, legacy Windsurf layout |

User-scoped entries can be used from other workspaces. Use only trusted clients and projects. Keep machine-specific paths out of commits. Setup writes absolute Node and server paths. Keep the checkout or local installation available. Remove entries before moving it or replacing the Node installation. Setup refuses conflicting entries, duplicate JSON keys and symlinked config paths.

## Inspect live activity

1. From the project root run `pnpm traceora mcp setup --client codex`. Check the printed project and confirm. Restart Codex. With an explicit client, live mode is the default. The demo can stay registered separately.
2. Follow the [playground instructions](./phase-3.md#try-the-checkout) to start the collector, Express and Vite in three terminals. Open DevTools, choose **Connect collector** and enter the single-use browser code. Run **Auto checkout** after pairing.
3. Ask Codex to call `traceora_status` on the live **traceora** server and show the approval instruction. In the collector terminal, type `approve CODE` with the displayed code. Only approve a request you initiated. The code expires in two minutes. The reader credential stays in process memory.
4. Ask Codex to call `traceora_status` again, then `traceora_issues` and `traceora_trace` for the failed checkout. DevTools → **AI connections** shows issued grants on the next heartbeat. The count can include clients that have closed.
5. Enter `revoke-mcp` in the collector to cancel all pending requests and grants. Each grant lasts up to 30 minutes. Clearing collector history, pairing again or quitting also cancels access. Disconnect alone can leave existing data available. Returned evidence cannot be recalled.

For an independent app, run the installed `traceora` binary from its project root or invoke `node /absolute/path/to/traceora/scripts/traceora.mjs` there. Use the same project directory, OS user and temporary directory for all connected processes. Live mode uses Unix sockets on macOS and Linux.

| App             | Integration                                                                                                                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React with Vite | Preview `traceora init`, then use `traceora init --apply` for the provider. Enable development-only connected mode and the Vite collector bridge as shown in the [playground](../examples/react-vite/vite.config.ts) and [provider](../examples/react-vite/src/main.tsx). |
| Express         | Preview middleware with `traceora init`. For late events use the [development producer](../examples/express-server/src/index.ts) with the same project as the browser.                                                                                                    |
| Next App Router | Preview the provider in the layout. Use a Node Route Handler with a producer and a same-origin development bridge for live mode. Without a bridge use a reviewed report.                                                                                                  |
| Other hosts     | Export reviewed format 1 JSON and use `traceora mcp setup --client codex --report /absolute/path/report.json`. The process reads the selected file once at launch.                                                                                                        |

Instrumentation setup and MCP registration are separate. The CLI leaves your dev-server bridge and producer choices explicit. See the [integration contract](./phase-3.md#integration-contract) and [tool reference](./phase-8.md#tools).

## Diagnose or remove

```sh
pnpm traceora mcp doctor --client codex --demo
pnpm traceora mcp doctor --client codex
pnpm traceora mcp remove --client codex --demo
pnpm traceora mcp remove --client codex
```

Repeat the original source flags for every command. For a custom report, use the same path. Doctor verifies registration and the eight tools, checks report loading or collector pairing and leaves authorization to the real client. If a client restarts, ask for a new approval code. If the collector is missing, start it in the correct directory. If the browser code expires, type `pair` in its terminal. Restart the client after removal and revoke active grants separately.

## Maintainer checks

Run `pnpm test:cli`, `pnpm test:mcp` and `pnpm check:tools` after building. The archive check installs both preview tarballs in a temporary project and requires dependency resolution. With Codex on PATH, `pnpm test:codex` uses an isolated home and an ephemeral thread to discover tools, inspect a saved failure, authorize live reads, retrieve a synthetic trace and verify revocation. It starts no model turn. The other four client targets have configuration tests only.
