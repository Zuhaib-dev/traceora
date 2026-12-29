import type { Section, Topic } from "./catalog";

function terminal(
  id: string,
  title: string,
  text: string,
  code: string,
  note?: string,
): Section {
  return { id, title, text, code, file: "Terminal", note };
}
export const workflows: Topic[] = [
  {
    slug: "checkout",
    group: "Getting started",
    title: "Debug a checkout",
    summary:
      "Give an assistant a saved trace, find the HTTP 400 and check its answer against five recorded events. You can try this without running the playground.",
    sections: [
      terminal(
        "build",
        "Install the CLI",
        "Use Node 22.13 or newer. Install the CLI in the project where you want to use the assistant. It includes the MCP server and sample report.",
        "npm install -D @traceora/cli@1.0.0",
      ),
      terminal(
        "demo",
        "Connect your assistant",
        "Choose Codex, Cursor, Claude Code, VS Code or Windsurf. Select demo, review the proposed configuration and confirm. Restart the client and open a new conversation.",
        "npx traceora mcp setup",
        "The demo uses synthetic data. A cloud assistant can send returned evidence to its provider and charge for model use.",
      ),
      {
        id: "evidence",
        title: "Check the answer",
        text: "Ask your assistant to call traceora_issues on traceora-demo and identify the failed request. Ask for evidence IDs and anything the report cannot establish.",
        rows: [
          ["evt_2", "The browser sent a POST."],
          [
            "evt_3",
            "The server recorded a database operation under that request.",
          ],
          [
            "evt_4",
            "The response was HTTP 400. This alone cannot identify the cause.",
          ],
        ],
      },
      terminal(
        "cleanup",
        "Remove the demo",
        "Run removal with the same client and source flags. Replace codex with your client if needed. Confirm removal and restart the client.",
        "npx traceora mcp remove --client codex --demo",
      ),
    ],
  },
  {
    slug: "cli",
    group: "Getting started",
    title: "CLI setup",
    summary:
      "Use @traceora/cli to inspect an application, review a small source edit and reverse it without changing dependencies.",
    sections: [
      terminal(
        "detect",
        "Inspect a project",
        "Run status in the directory containing package.json. Run doctor after setup to check dependencies and the managed entry.",
        "npx traceora status",
      ),
      terminal(
        "init",
        "Review instrumentation",
        "In your app with the matching adapter installed, review the change first. Only run the second command after reviewing the proposed diff.",
        "npx traceora init\nnpx traceora init --apply",
      ),
      {
        id: "targets",
        title: "Choose an entry point",
        text: "For a mixed app, pass --framework react, --framework next or --framework express on setup and rollback. The CLI stops on ambiguous entry files. It leaves manual integrations intact.",
        rows: [
          [
            "React + Vite",
            "Wrap the root render in src/main.tsx. Add the development bridge separately for live access.",
          ],
          [
            "Next App Router",
            "Wrap children in the root layout. Use Node Route Handlers for server work.",
          ],
          [
            "Express",
            "Register middleware after the top-level app declaration. Enable the adapter in development.",
          ],
        ],
      },
      terminal(
        "undo",
        "Roll back a managed edit",
        "Review removal first. Review changed markers manually if the CLI cannot reproduce the original edit.",
        "npx traceora remove\nnpx traceora rollback --apply",
      ),
    ],
  },
  {
    slug: "mcp",
    group: "Getting started",
    title: "Live MCP",
    summary:
      "Connect a paired browser to a read-only assistant. The collector and @traceora/mcp run locally on macOS or Linux.",
    sections: [
      terminal(
        "register",
        "Register the live server",
        "From your project root with @traceora/cli installed, choose a client and confirm the printed path. Restart your assistant. Use the same project directory, user and temporary directory throughout.",
        "npx traceora mcp list\nnpx traceora mcp setup --client codex",
        "Codex and legacy Windsurf settings apply across workspaces. Cursor, Claude Code and VS Code use project files. Keep local paths out of Git.",
      ),
      terminal(
        "collector",
        "Start the collector",
        "Leave this terminal running. The browser pairing code lasts two minutes. Enter pair to generate a fresh one.",
        "npx traceora collector",
      ),
      {
        id: "bridge",
        title: "Enable the Vite bridge",
        text: "For a React app with Vite, install @traceora/node and @traceora/vite-plugin as development dependencies. Merge the following into your Vite config. Start Vite in the same project as the collector.",
        file: "vite.config.ts",
        code: `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { collectorBridge } from "@traceora/node";
import { traceoraPlugin } from "@traceora/vite-plugin";

export default defineConfig({
  server: { host: "127.0.0.1", port: 5198, strictPort: true },
  plugins: [
    traceoraPlugin({
      collector: collectorBridge(process.cwd(), "http://127.0.0.1:5198"),
    }),
    react(),
  ],
});`,
      },
      {
        id: "browser",
        title: "Pair your browser",
        text: "Enable connected mode on the provider in development. Open http://127.0.0.1:5198, choose Connect collector in DevTools and enter the browser code. Trigger a request after pairing.",
        file: "src/main.tsx",
        code: `<TraceoraProvider config={{
  devtools: true,
  autoTrace: true,
  connectedMode: import.meta.env.DEV,
  propagateRequestId: true,
}}>
  <App />
</TraceoraProvider>`,
      },
      {
        id: "approval",
        title: "Approve a reader",
        text: "Ask the assistant to call traceora_status on the live traceora server. In the collector terminal enter approve followed by the displayed code within two minutes. Ask for traceora_issues and inspect the evidence with traceora_trace.",
        note: "Only approve a request you initiated. Each grant lasts up to 30 minutes. Enter revoke-mcp in the collector to stop all readers. Disconnect alone can leave existing evidence accessible.",
      },
      terminal(
        "doctor",
        "Check pairing",
        "Doctor verifies the registration, eight tools and collector session. Open AI connections in DevTools for issued grants. A restarted client needs a new approval.",
        "npx traceora mcp doctor --client codex",
      ),
    ],
  },
  {
    slug: "devtools",
    group: "Guides",
    title: "Trace a request",
    summary:
      "Compare a manual checkout with automatic tracing, filter the waterfall and decide whether a finding explains the failure.",
    sections: [
      {
        id: "capture",
        title: "Choose how to trace",
        text: "In the Vite example, Checkout passes an explicit handle. Auto checkout uses a native interaction. Enable autoTrace on the development provider to group synchronous fetch, XHR and navigation events.",
        file: "src/main.tsx",
        code: "<TraceoraProvider config={{ devtools: true, autoTrace: true }}>\n  <App />\n</TraceoraProvider>",
        note: "Use trace.fetch after an await when you know the relationship. Background polling and timers may have independent trace IDs.",
      },
      {
        id: "filters",
        title: "Narrow the timeline",
        text: "Open Network and select a result. Select a waterfall step to see the matching event. On a narrow panel use Back to events.",
        rows: [
          [
            "method:POST status:4xx",
            "Find a POST with a client error on the same request.",
          ],
          [
            "type:DATABASE_QUERY",
            "Show groups containing a database operation.",
          ],
          ["id:evt_3", "Inspect the matching event in the saved checkout."],
        ],
      },
      {
        id: "insights",
        title: "Inspect the evidence",
        text: "Open Perf to inspect failed or repeated requests, slow queries and render bursts. Compare evidence IDs and confidence. A retry or intentional poll can explain repeated work. Pin a trace to compare it with a second run.",
      },
      {
        id: "network",
        title: "Simulate a response",
        text: "Use the mock controls on a live fetch to simulate delay, rate limiting or offline behavior. Remove the mock before checking the real response. Confirmed replay sends another request and can repeat a write.",
        note: "Request and response body capture are opt-in. Leave them off for private data. Imported reports cannot replay requests.",
      },
    ],
  },
  {
    slug: "state",
    group: "Guides",
    title: "Query and store activity",
    summary:
      "Inspect TanStack Query 5, Zustand 5 and Redux Toolkit 2 subscriptions alongside the request that changed the UI.",
    sections: [
      {
        id: "adapters",
        title: "Subscribe once",
        text: "Use existing client and store instances. In React, pass the emitter from useTraceora() and return the cleanup from an effect. Choose only the subscriptions your app uses.",
        file: "subscriptions.ts",
        code: 'import { instrumentQueryClient, instrumentZustand, instrumentReduxToolkit } from "@traceora/core";\n\nconst stopQuery = instrumentQueryClient(queryClient, emitter);\nconst stopCart = instrumentZustand(cartStore, emitter);\nconst stopRedux = instrumentReduxToolkit(reduxStore, emitter);\n\nfunction dispose() {\n  stopQuery();\n  stopCart();\n  stopRedux();\n}',
      },
      {
        id: "rollback",
        title: "Follow a rollback",
        text: "Open State and filter Query cache by local cache ID. Check mutation outcome and Store changes. Use an individual mutation’s meta.traceoraTraceId and trace.fetch to establish the connection. Wrap only synchronous writes with traceStoreWrite.",
        note: "Values require a selector. Select the smallest safe projection and avoid subscribing twice through middleware.",
      },
    ],
  },
  {
    slug: "reports",
    group: "Guides",
    title: "Review and share",
    summary:
      "Turn a Playwright attachment or a browser session into a reviewed report for a teammate or a local MCP client.",
    sections: [
      {
        id: "export",
        title: "Review before sharing",
        text: "Choose Review and export. Remove private labels and identifiers from the JSON draft. Switch to Markdown for an issue summary. Returning to JSON restores your JSON edits. Only JSON can be reopened.",
      },
      terminal(
        "report",
        "Open a saved report",
        "Download traceora-report.json from your test artifacts or use a reviewed DevTools export. Adjust the path below. The server reads the selected file once at startup.",
        "npx traceora mcp setup --client codex --report ./traceora-report.json",
        "Removing access cannot recall summaries already returned to a client. Treat IDs as potentially sensitive.",
      ),
      {
        id: "compare",
        title: "Compare with a live run",
        text: "Pin the live trace before opening the saved JSON in DevTools. Compare duration, count and status. Choose Go live to resume the session. Imported reports never populate the collector.",
      },
    ],
  },
  {
    slug: "tools",
    group: "Reference",
    title: "MCP tools",
    summary:
      "Eight read-only tools expose structured evidence. Start with status, list traces and drill down with a consistent revision.",
    sections: [
      {
        id: "tools",
        title: "Select a tool",
        text: "The client chooses a single source at launch. Tools cannot select files, edit source, replay traffic or change permissions.",
        rows: [
          [
            "traceora_status",
            "Check availability or request a live approval code.",
          ],
          ["traceora_sessions", "List the session exposed by this server."],
          ["traceora_traces", "List grouped interactions."],
          [
            "traceora_trace",
            "Pass traceId to inspect the events in one group.",
          ],
          ["traceora_activity", "Filter by kind, adapter or traceId."],
          [
            "traceora_issues",
            "Read rule findings and supporting evidence IDs.",
          ],
          [
            "traceora_compare",
            "Pass left and right trace IDs to compare two runs.",
          ],
          ["traceora_report_summary", "Count events, traces and findings."],
        ],
      },
      {
        id: "limits",
        title: "Keep results consistent",
        text: "Pass the returned session and revision when drilling down. If the snapshot changes, list again. Repeat filters and send nextCursor as cursor. Lists default to 20 rows, with up to 100 per page and 32 KiB per tool result.",
        note: "MCP omits raw payloads, SQL, stack frames, free-text errors and state values. Check the source locally for context.",
      },
    ],
  },
  {
    slug: "troubleshooting",
    group: "Reference",
    title: "Connection problems",
    summary:
      "Identify which step failed before changing permissions or restarting a session.",
    sections: [
      {
        id: "checks",
        title: "Find the missing step",
        text: "Check one boundary at a time.",
        rows: [
          [
            "No tools",
            "Build the checkout, run mcp doctor with the original client and source flags, then restart the client.",
          ],
          [
            "No pairing control",
            "Check the Vite bridge, exact loopback origin and connectedMode. Standard mode does not start a collector.",
          ],
          [
            "No events",
            "Trigger a new action after pairing. History and imported reports stay local to the tab.",
          ],
          [
            "Approval expired",
            "Call traceora_status again. Enter the new approval command in the collector terminal.",
          ],
          [
            "Conflicting entry",
            "Review the existing registration. Remove the old source from the original checkout before moving paths.",
          ],
        ],
      },
      terminal(
        "remove",
        "Remove live registration",
        "Revoke existing readers in the collector with revoke-mcp. Confirm removal and restart the assistant.",
        "npx traceora mcp remove --client codex",
      ),
    ],
  },
  {
    slug: "releases",
    group: "Reference",
    title: "Migration and rollback",
    summary:
      "Upgrade from 0.5.2 one integration at a time. Keep a known-good lockfile and a sample report.",
    sections: [
      {
        id: "baseline",
        title: "Keep a baseline",
        text: "Record your installed versions and export a reviewed format 1 report. Upgrade all Traceora dependencies together. Keep explicit trace calls. Standard mode works without a collector.",
      },
      {
        id: "verify",
        title: "Verify an existing workflow",
        text: "Open a format 1 JSON report and check the HTTP status. Repeat a request, navigate and return. A tab restores up to 200 summaries. Use distinct storageKey values for apps sharing an origin.",
      },
      {
        id: "rollback",
        title: "Restore your previous version",
        text: "Revoke readers, remove any client registration, then quit the collector. Undo managed edits before restoring dependencies. Restore the original manifest and lockfile, reinstall with your package manager and restart the app.",
      },
    ],
  },
];
