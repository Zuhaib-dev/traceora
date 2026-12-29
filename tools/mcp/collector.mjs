#!/usr/bin/env node
import { startCollector } from "@traceora/node";
import { createInterface } from "node:readline";
const collector = await startCollector(process.cwd());
const prompt = createInterface({
  input: process.stdin,
  output: process.stdout,
});
console.log(
  "Cloud assistants may forward summaries. Approve only codes requested from a trusted client.\nTraceora local collector · run pair, status, insights, mcp, approve CODE, revoke-mcp, revoke or quit",
);
function pair() {
  console.log("Single-use code (2 minutes)", collector.issueCode());
}
pair();
prompt.on("line", async (line) => {
  if (line.trim().startsWith("approve ")) {
    try {
      collector.approveReader(line.trim().slice(8).trim());
      console.log(
        "Read-only MCP access granted for 30 minutes. Enter revoke-mcp to stop.",
      );
    } catch (error) {
      console.error(error.message);
    }
    return;
  }
  switch (line.trim()) {
    case "pair":
      pair();
      break;
    case "status": {
      const { events, generation, dropped } = await collector.read();
      console.log({ generation, events: events.length, dropped });
      break;
    }
    case "insights": {
      const findings = await collector.insights();
      console.table(
        findings
          .slice(0, 20)
          .map(({ ruleId, severity, confidence, detail, evidenceIds }) => ({
            ruleId,
            severity,
            confidence,
            detail,
            event: evidenceIds[0],
          })),
      );
      console.log(findings.length, "findings");
      break;
    }
    case "mcp":
      console.log(
        "A cloud assistant may forward tool results and incur charges. Use a local client for offline use. Ask your assistant for traceora_status. Only for the intended client, enter approve CODE within two minutes for 30 minutes of read access. For manual tokens use grant-mcp.",
      );
      break;
    case "grant-mcp":
      try {
        console.log(
          "Set TRACEORA_READER in your local MCP client environment only",
          collector.issueReader(),
        );
      } catch (error) {
        console.error(error.message);
      }
      break;
    case "revoke-mcp":
      collector.revokeReaders();
      console.log("Reader grants revoked");
      break;
    case "revoke":
      collector.revoke();
      console.log("Session revoked");
      break;
    case "quit":
      prompt.close();
      break;
  }
});
prompt.on("close", () => void collector.close());
process.once("SIGTERM", () => prompt.close());
