import { startCollector } from "../packages/node/dist/index.mjs";
import { createInterface } from "node:readline";
const collector = await startCollector(process.cwd());
const prompt = createInterface({
  input: process.stdin,
  output: process.stdout,
});
console.log("Traceora local collector · run pair, status, revoke or quit");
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
