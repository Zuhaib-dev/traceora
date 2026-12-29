# @traceora/mcp

Development preview for Node 22.13+. Run a read-only Traceora server over stdio. The package bundles its tracing runtime. No account, hosted collector or model key is required by Traceora.

For a saved report configure your client to launch `traceora-mcp --report /absolute/reviewed.json`. For live traces run `traceora-collector` in the project root, pair DevTools, then launch `traceora-mcp --connect /absolute/project` through your client. Ask for `traceora_status` and approve the displayed code in the collector terminal. Use `revoke-mcp` to cancel every grant. Live mode requires macOS or Linux.

[Setup, privacy and troubleshooting](https://github.com/zuhaib-dev/traceora/blob/main/docs/phase-10.5.md)
