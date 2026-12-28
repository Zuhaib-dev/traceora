import { startCollector } from "../packages/node/dist/index.mjs";
import { createInterface } from "node:readline";
const collector = await startCollector(process.cwd());
const prompt = createInterface({
  input: process.stdin,
  output: process.stdout,
});
console.log(
  "Traceora local collector · run pair, status, insights, revoke or quit",
);
function pair() {
  console.log("Single-use code (2 minutes)", collector.issueCode());
}
pair();
prompt.on("line", async (line) => {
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
