#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { createHash, randomBytes } from "node:crypto";
import { open } from "node:fs/promises";
import {
  parseDiagnosticReport,
  projectTraceEvent,
  analyzeInsights,
  MAX_REPORT_BYTES,
} from "@traceora/core";
import { localCall } from "@traceora/node";

// The owner selects exactly one source at launch. Tools accept no paths or credentials.
const [flag, path, ...extra] = process.argv.slice(2);
if (
  !path ||
  extra.length ||
  !["--report", "--project", "--connect"].includes(flag)
) {
  console.error(
    "Usage: node scripts/mcp.mjs --report FILE | --connect DIRECTORY | --project DIRECTORY",
  );
  process.exit(2);
}
const mode = flag === "--report" ? "report" : "live";
const guided = flag === "--connect";
const token = guided
  ? randomBytes(24).toString("hex")
  : process.env.TRACEORA_READER;
delete process.env.TRACEORA_READER;
const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 24);
async function fixture() {
  const file = await open(path, "r");
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > MAX_REPORT_BYTES) throw Error();
    const report = parseDiagnosticReport(await file.readFile("utf8"));
    return {
      events: report.events,
      session: "report-" + digest(report.events),
      generation: 0,
    };
  } finally {
    await file.close();
  }
}
const saved = mode === "report" ? await fixture().catch(() => null) : null;
async function snapshot() {
  const data =
    mode === "report"
      ? saved
      : token
        ? await localCall(path, { version: 1, op: "mcp", token }).catch(
            () => null,
          )
        : null;
  if (!data?.session || !data.events) return null;
  const events = data.events.map((e) => projectTraceEvent(e, "mcp"));
  const { session, generation, dropped = 0 } = data;
  const revision = digest([session, generation, dropped, events]);
  return { events, session, generation, dropped, revision };
}
const server = new McpServer({ name: "traceora", version: "1.0.0-dev" });
const id = z.string().regex(/^[\w.-]{1,128}$/);
const common = { session: id.optional(), revision: id.optional() };
const paging = {
  limit: z.number().int().min(1).max(100).optional(),
  cursor: z
    .string()
    .regex(/^[a-f0-9]{24}:[0-9]{1,6}$/)
    .optional(),
};
const result = (value, isError = false) => ({
  isError,
  content: [{ type: "text", text: JSON.stringify(value) }],
});
const error = (message) => result({ error: message }, true);
async function guidance() {
  if (!guided) return setup;

  const requested = await localCall(path, {
    version: 1,
    op: "request-mcp",
    token,
  }).catch(() => null);
  if (requested?.status !== "ok")
    return "Start traceora collector in the configured project, pair DevTools and retry traceora_status. Check pending reader limits.";
  const code = requested.token;
  return (
    "Only if you trust this assistant, enter approve " +
    code +
    " in the collector terminal within two minutes. This grants read access for 30 minutes. Cloud clients may forward summaries. Retry traceora_status."
  );
}
const setup =
  mode === "live"
    ? "Start the selected project collector, pair a browser and grant a fresh TRACEORA_READER."
    : "Provide a valid reviewed Traceora JSON report at launch.";
function register(name, description, schema, run) {
  server.registerTool(
    "traceora_" + name,
    {
      description,
      inputSchema: z.object({ ...common, ...schema }).strict(),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (args) => {
      try {
        const s = await snapshot();
        if (!s)
          return name === "status"
            ? result({ available: false, mode, setup: await guidance() })
            : error(
                guided ? "Call traceora_status for connection steps." : setup,
              );
        if (args.session && args.session !== s.session)
          return error("Session denied");
        if (args.revision && args.revision !== s.revision)
          return error("Snapshot expired. Refresh the trace list.");
        const { cursor, limit = 20, revision, ...filter } = args;
        const key = digest([name, s.revision, filter]);
        const [scope, start] = cursor?.split(":") ?? [key, "0"];
        if (scope !== key) return error("Cursor expired or mismatched");
        const rows = run(s, args);
        if (!rows) return error("Trace unavailable in this session");
        const offset = Number(start);
        if (offset > rows.length) return error("Invalid offset");
        const page = {
          session: s.session,
          revision: s.revision,
          generation: s.generation,
          dropped: s.dropped,
          total: rows.length,
          rows: rows.slice(offset, offset + limit),
        };
        // Budget the escaped JSON-RPC text as well as the inner document.
        while (
          page.rows.length &&
          Buffer.byteLength(JSON.stringify(result(page))) > 31600
        )
          page.rows.pop();
        if (!page.rows.length && offset < rows.length)
          return error("Row exceeds response budget");
        const next = offset + page.rows.length;
        return result({
          ...page,
          truncated: next < rows.length,
          nextCursor: next < rows.length ? key + ":" + next : null,
        });
      } catch {
        return error("Snapshot unavailable. Check the selected source.");
      }
    },
  );
}
const trace = (e) => e.traceId ?? e.id;
function groups(events) {
  const map = new Map();
  for (const e of events) {
    const key = trace(e);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(e);
  }
  return map;
}
function summary([traceId, items]) {
  let first = Infinity,
    last = -Infinity,
    failures = 0;
  for (const e of items) {
    first = Math.min(first, e.timestamp - (e.duration ?? 0));
    last = Math.max(last, e.timestamp);
    if (
      e.type.includes("ERROR") ||
      e.metadata?.status === "error" ||
      e.metadata?.status >= 400
    )
      failures++;
  }
  return {
    traceId,
    events: items.length,
    first,
    last,
    elapsedMs: last - first,
    failures,
  };
}
register("status", "Check the configured local source.", {}, (s) => [
  { available: true, mode, events: s.events.length },
]);
register("sessions", "List only the authorized session.", {}, (s) => [
  { session: s.session, mode },
]);
register(
  "traces",
  "List trace IDs, elapsed time and error event counts.",
  paging,
  (s) => Array.from(groups(s.events), summary).sort((a, b) => b.last - a.last),
);
register(
  "trace",
  "Read structural events of one trace.",
  { ...paging, traceId: id },
  (s, a) => groups(s.events).get(a.traceId),
);
register(
  "issues",
  "Inspect local diagnostics and evidence IDs.",
  { ...paging, traceId: id.optional() },
  (s, a) =>
    analyzeInsights(s.events)
      .filter((f) => !a.traceId || a.traceId === f.traceId)
      .map(
        ({
          ruleId,
          traceId,
          severity,
          confidence,
          evidenceIds,
          occurrences,
        }) => ({
          ruleId,
          traceId,
          severity,
          confidence,
          occurrences,
          evidenceIds: evidenceIds.slice(0, 100),
          evidenceTruncated: evidenceIds.length > 100,
        }),
      ),
);
const filters = {
  request: (e) => e.type.startsWith("NETWORK_"),
  query: (e) => e.metadata?.cacheKind === "query",
  mutation: (e) => e.metadata?.cacheKind === "mutation",
  state: (e) => e.type === "STATE_CHANGE",
  render: (e) => e.type === "COMPONENT_RENDER",
  error: (e) =>
    e.type.includes("ERROR") ||
    e.metadata?.status === "error" ||
    e.metadata?.status >= 400,
  database: (e) => e.type === "DATABASE_QUERY",
};
register(
  "activity",
  "Filter structural activity by kind or adapter.",
  {
    ...paging,
    kind: z.enum(Object.keys(filters)).optional(),
    adapter: z.enum(["tanstack", "redux", "zustand"]).optional(),
    traceId: id.optional(),
  },
  (s, a) =>
    s.events.filter(
      (e) =>
        (!a.traceId || trace(e) === a.traceId) &&
        (!a.kind || filters[a.kind](e)) &&
        (!a.adapter || e.metadata?.adapter === a.adapter),
    ),
);
register(
  "compare",
  "Compare two traces from this snapshot.",
  { left: id, right: id },
  (s, a) => {
    const map = groups(s.events);
    if (!map.has(a.left) || !map.has(a.right)) return;
    const left = summary([a.left, map.get(a.left)]),
      right = summary([a.right, map.get(a.right)]);
    return [
      {
        left,
        right,
        elapsedDeltaMs: right.elapsedMs - left.elapsedMs,
        eventDelta: right.events - left.events,
      },
    ];
  },
);
register(
  "report_summary",
  "Count events, groups and findings without payloads.",
  {},
  (s) => [
    {
      events: s.events.length,
      traces: groups(s.events).size,
      issues: analyzeInsights(s.events).length,
    },
  ],
);
await server.connect(new StdioServerTransport());
