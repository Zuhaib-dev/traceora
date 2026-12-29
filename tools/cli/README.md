# @traceora/cli

[![@traceora/cli on npm](https://img.shields.io/npm/v/@traceora/cli?logo=npm&color=cb3837)](https://www.npmjs.com/package/@traceora/cli) [![@traceora/cli monthly downloads](https://img.shields.io/npm/dm/@traceora/cli?label=downloads%2Fmonth&color=007d76)](https://www.npmjs.com/package/@traceora/cli) [![MIT license](https://img.shields.io/npm/l/@traceora/cli?color=6355b5)](https://github.com/zuhaib-dev/traceora/blob/main/LICENSE)

Review instrumentation edits, register a read-only MCP server and check the connection from your terminal.

**v1.0.0** · Node 22.13+ · [Guided setup](https://github.com/zuhaib-dev/traceora/blob/main/docs/phase-10.5.md) · [Rollback](https://github.com/zuhaib-dev/traceora/blob/main/docs/migration.md)

## Install from npm

Install in your project with Node 22.13 or newer. Keep the installation in place while the client is configured.

```sh
npm install -D @traceora/cli
```

[Package guide](https://traceora-web.vercel.app/docs/cli) · [MCP tools](https://traceora-web.vercel.app/docs/tools)

## Try a saved checkout

```sh
npx traceora mcp setup --demo
```

Choose an assistant. Review the proposed path and confirm. Restart your assistant and ask it to call `traceora_issues` on **traceora-demo**. The expected result is a failed request with HTTP 400.

## Choose a workflow

For a project declaring multiple frameworks, add `--framework react`, `--framework next` or `--framework express` to the setup and rollback commands.

| Command from your app                           | Result                                                                                      |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `npx traceora init`                             | Review a provider or middleware edit in a supported app. Add `--apply` only after review.   |
| `npx traceora rollback`                         | Review removal of the managed edit.                                                         |
| `npx traceora mcp list`                         | Show detection hints and paths for Codex, Cursor, Claude Code, VS Code and legacy Windsurf. |
| `npx traceora mcp setup --client codex`         | Register this directory for live access after confirmation.                                 |
| `npx traceora mcp doctor --client codex --demo` | Check the demo registration and all eight tools.                                            |
| `npx traceora mcp remove --client codex --demo` | Review and remove the demo registration.                                                    |

Keep the installation path stable. Codex and Windsurf registrations apply across workspaces. Never commit local client settings or credentials. Live mode needs a paired collector on macOS or Linux. Stop readers with `revoke-mcp` in the collector before removing a live registration.

For a package containing both React and Express, select the target explicitly with `npx traceora init --framework react` or `--framework express`. Use the same target for rollback.
