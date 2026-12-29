import { localCall } from "@traceora/node";
export async function checkCollector(project) {
  const reply = await localCall(project, {
    version: 1,
    op: "mcp-health",
  }).catch(() => null);
  if (!reply)
    return "Collector unavailable. Run traceora collector in this project and check TMPDIR.";
  if (reply.status === "stale")
    return "Collector online. Pair a browser in Traceora DevTools.";
  if (reply.status !== "ok")
    return "Restart the collector with the current Traceora CLI.";
}
