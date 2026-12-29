# @traceora/cli

Preview instrumentation edits, register a read-only MCP server and check the connection from your terminal.

**v1 development preview** · Node 22.13+ · [Guided setup](https://github.com/zuhaib-dev/traceora/blob/main/docs/phase-10.5.md) · [Rollback](https://github.com/zuhaib-dev/traceora/blob/main/docs/migration.md)

## Try a saved checkout

Run these commands in the Traceora repository after installing workspace dependencies with pnpm 12.6.0.

```sh
pnpm build
pnpm traceora mcp setup
```

Choose an assistant and **demo**. Review the proposed path and confirm. Restart your assistant and ask it to call `traceora_issues` on **traceora-demo**. The expected result is a failed request with HTTP 400.

## Choose a workflow

| Command from the workspace root                  | Result                                                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `pnpm traceora init ../my-app`                   | Preview a provider or middleware edit in a supported app. Add `--apply` only after review.  |
| `pnpm traceora rollback ../my-app`               | Preview removal of the managed edit.                                                        |
| `pnpm traceora mcp list`                         | Show detection hints and paths for Codex, Cursor, Claude Code, VS Code and legacy Windsurf. |
| `pnpm traceora mcp setup --client codex`         | Register this directory for live access after confirmation.                                 |
| `pnpm traceora mcp doctor --client codex --demo` | Check the demo registration and all eight tools.                                            |
| `pnpm traceora mcp remove --client codex --demo` | Review and remove the demo registration.                                                    |

Keep the installation path stable. Codex and Windsurf registrations apply across workspaces. Never commit local client settings or credentials. Live mode needs a paired collector on macOS or Linux. Stop readers with `revoke-mcp` in the collector before removing a live registration.
