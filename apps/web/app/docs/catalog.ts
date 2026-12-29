import { workflows } from "./workflows";
import {
  type Edition,
  releaseVersion,
  versionLabel,
  packages,
} from "./releases";

export interface Section {
  id: string;
  title: string;
  text: string;
  file?: string;
  code?: string;
  install?: string;
  dev?: boolean;
  rows?: [string, string][];
  note?: string;
}
export interface Topic {
  slug: string;
  group: "Getting started" | "Packages" | "Guides" | "Reference";
  title: string;
  summary: string;
  sections: Section[];
}

export function catalog(edition: Edition = "stable"): Topic[] {
  const archived = edition === "archived";
  const current = !archived;
  const version = versionLabel[edition];
  function install(names: string[], text: string, dev = false): Section {
    return {
      id: "install",
      title: "Install the " + (names.length === 1 ? "package" : "packages"),
      text,
      dev,
      install: names.map((n) => "@traceora/" + n + "@" + version).join(" "),
    };
  }
  function pkg(
    slug: string,
    title: string,
    summary: string,
    setup: Section,
    ...sections: Section[]
  ): Topic {
    return {
      slug,
      title,
      summary,
      group: "Packages",
      sections: [setup, ...sections],
    };
  }
  const provider: Section = {
    id: "provider",
    title: "Wrap your app",
    text: "Mount the provider above your router so it stays active when you change pages. The error boundary catches render failures.",
    note: current
      ? undefined
      : "In v0.5.0, mounting TraceoraDevtools can cause a render loop. This example reads events in the console. Use the current release to try the fixed panel.",
    file: "src/main.tsx",
    code: `import { createRoot } from "react-dom/client";
import {
  TraceoraProvider,
  TraceoraErrorBoundary,
} from "@traceora/react";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <TraceoraProvider${current ? ' config={{ devtools: true, storageKey: "my-app" }}' : ""}>
    <TraceoraErrorBoundary>
      <App />
    </TraceoraErrorBoundary>
  </TraceoraProvider>
);`,
  };
  const button: Section = {
    id: "trace",
    title: "Trace a button click",
    text: "Render this button in App. Replace /api/users with a GET endpoint in your app. The click, request and status update share one trace ID.",
    file: "src/LoadUsers.tsx",
    code: `import { useTrace${current ? "" : ", useTraceora"} } from "@traceora/react";

export function LoadUsers() {
  const startTrace = useTrace();${current ? "" : "\n  const emitter = useTraceora();"}

  async function load() {
    const trace = startTrace("Load users");
    const response = await trace.fetch("/api/users");
    trace.emit({
      type: "STATE_CHANGE",
      source: "Users request finished",
      metadata: { status: response.status },
    });${
      current
        ? ""
        : `
    console.table(emitter.getAll().filter(
      event => event.traceId === trace.traceId
    ));`
    }
  }

  return <button onClick={load}>Load users</button>;
}`,
  };
  const verify: Section = {
    id: "verify",
    title: "Inspect the timeline",
    text: current
      ? "Start your development server, open the app and click Load users. Open the floating Traceora button and select the request. Check its status, duration and trace ID. A 404 still records a response. Check the endpoint if you expected a 200."
      : "Start your Vite development server, open the browser console and click Load users. Look for USER_INTERACTION, NETWORK_REQUEST, NETWORK_RESPONSE and STATE_CHANGE with one traceId. If the request returns 404, check the endpoint path.",
    note: "For server events, add the Express middleware or wrap a Next.js Route Handler. A browser request alone only shows the client side.",
  };
  const origins: Section = {
    id: "origins",
    title: "Connect a separate API origin",
    text: 'For a Vite frontend on port 5173, call trace.fetch("http://localhost:4000/api/users") and add the API origin to the browser provider. Configure CORS on the server separately.',
    file: "Browser provider",
    code: `<TraceoraProvider
  config={{ allowedTracingOrigins: ["http://localhost:4000"] }}
>
  {children}
</TraceoraProvider>`,
    rows: [
      ["Access-Control-Allow-Origin", "http://localhost:5173"],
      [
        "Access-Control-Allow-Headers",
        "Include X-Traceora-TraceId and the other headers your request uses.",
      ],
      [
        "Access-Control-Expose-Headers",
        "Include X-Traceora-Events so browser code can read the response.",
      ],
    ],
    note: current
      ? "Use exact trusted origins. When network instrumentation is connected, trace.fetch respects the provider rules."
      : "Only call trace.fetch with trusted URLs. In v0.5.0 it explicitly sends the trace ID even outside the automatic origin rules.",
  };
  const server: Section = {
    id: "verify",
    title: "Verify the round trip",
    text: "Run the server with NODE_ENV=development. Call /api/users with trace.fetch from the quickstart. Inspect the request and response headers in the browser Network tab.",
    rows: [
      [
        "X-Traceora-TraceId",
        "The request carries an ID of 1–128 letters, digits, underscores or hyphens.",
      ],
      [
        "X-Traceora-Events",
        "The response includes events emitted while handling that ID. Look for Users API in the timeline.",
      ],
    ],
    note: current
      ? "The server defaults to development only. Set enabled explicitly in a test environment. The optional allowedOrigins list checks requests with an Origin header and does not replace authentication or CORS."
      : "Only enable the adapter on a trusted development server. Keep traced responses out of shared caches.",
  };
  const build = install(
    ["core", "react"],
    "Start with a Vite app running React and React DOM 18 or 19. Install both packages from the app directory.",
  );
  const topics: Topic[] = [
    {
      slug: "",
      group: "Getting started",
      title: "Quickstart",
      summary:
        "Follow a click from a React component to a network request in your browser. Traceora keeps the timeline local.",
      sections: [build, provider, button, verify],
    },
    {
      slug: "installation",
      group: "Getting started",
      title: "Choose your stack",
      summary:
        "Pick the smallest set of Traceora packages for your application, then follow the setup guide for each runtime.",
      sections: [
        {
          id: "frameworks",
          title: "Browser and framework support",
          text: "Keep Traceora packages on the same version. Install framework peers in the app that runs them.",
          rows: [
            [
              "React",
              "React and React DOM 18 or 19. Add @traceora/react and @traceora/core.",
            ],
            [
              "Vite",
              "Use @traceora/vite-plugin with Vite 5–8 and the React integration for source links and component events.",
            ],
            [
              "Next.js",
              "Use @traceora/next in the App Router on Next.js 13–16. Server instrumentation needs the Node.js runtime.",
            ],
            [
              "Vanilla JavaScript",
              "Use @traceora/core for a bounded event store without a React dependency.",
            ],
          ],
        },
        {
          id: "backend",
          title: "Server and testing support",
          text: "Use a recent Node.js runtime with Web Crypto, such as Node.js 22. Install only the integrations you use.",
          rows: [
            [
              "Express",
              "Register @traceora/express before routes on Express 4 or 5.",
            ],
            [
              "Database",
              "Use @traceora/node with optional Prisma Client 5 or Mongoose 8 inside an active trace.",
            ],
            [
              "Playwright",
              "Install @traceora/playwright in the test workspace. Enable Traceora in the browser application.",
            ],
          ],
        },
        {
          id: "versions",
          title: "Check installed versions",
          text: "Run this from the application directory. Look for duplicate core or React adapters if hooks cannot find the provider.",
          file: "Terminal",
          code: "npm ls @traceora/core @traceora/react @traceora/node",
        },
      ],
    },
    pkg(
      "core",
      "Core",
      "Create traces, collect events and instrument browser requests without a UI framework.",
      install(
        ["core"],
        "Use the runtime directly in a browser or a Node.js app with Web Crypto.",
      ),
      {
        id: "store",
        title: "Create an event store",
        text: "Pass a positive event limit to EventStore. When it fills, older entries drop out first. Use startTrace to group related work and subscribe to listen for new events.",
        file: "tracing.ts",
        code: `import { EventEmitter, EventStore } from "@traceora/core";

export const emitter = new EventEmitter(new EventStore(500));
const stop = emitter.subscribe(event => console.log(event.type));
const trace = emitter.startTrace("Apply filters");
trace.emit({ type: "STATE_CHANGE", source: "Filter changed" });
const events = emitter.getAll();
stop();`,
      },
      {
        id: "network",
        title: "Instrument fetch and XMLHttpRequest",
        text: "Call setupNetworkInstrumentation once in the browser and dispose it when the app unmounts. Skip this step when a React provider already owns instrumentation.",
        file: "browser.ts",
        code: `import { setupNetworkInstrumentation } from "@traceora/core";
import { emitter } from "./tracing";

const stop = setupNetworkInstrumentation(emitter);
try {
  await emitter.startTrace("Refresh").fetch("/api/users");
} finally {
  stop?.();
}`,
      },
      {
        id: "api",
        title: "Event API",
        text: "Compare the traceId on the interaction and state events to verify the connection.",
        rows: [
          [
            "emit(event)",
            "Adds a type, source and optional metadata to the timeline with an ID and timestamp.",
          ],
          [
            "startTrace(name, metadata?)",
            "Returns traceId, emit and fetch. Pass the handle into async work to keep requests connected.",
          ],
          [
            "getAll() / clear()",
            "Read the current events or empty the store. Clear also signals subscribers.",
          ],
          [
            "subscribe(listener)",
            "Returns an unsubscribe function. Dispose subscriptions during teardown.",
          ],
        ],
      },
      {
        ...origins,
        file: "browser.ts",
        text: "For a separate API on port 4000, configure trusted origins when connecting the browser instrumentation. Configure CORS on the server separately.",
        code: `const stop = setupNetworkInstrumentation(emitter, {
  allowedTracingOrigins: ["http://localhost:4000"],
});`,
      },
    ),
    pkg(
      "react",
      "React",
      "Capture component activity, browser errors and network requests with a single provider in React 18 or 19.",
      build,
      provider,
      button,
      {
        id: "hooks",
        title: "Track a component",
        text: "Call useComponentTrace at the top of a component for mount, render and unmount events. Skip the manual hook on components already instrumented by Vite. Use useTraceora to access the provider’s emitter.",
        file: "UserCount.tsx",
        code: `import { useComponentTrace } from "@traceora/react";

export function UserCount({ count }: { count: number }) {
  useComponentTrace("UserCount");
  return <output>{count} users</output>;
}`,
      },
      {
        id: "config",
        title: "Provider configuration",
        text: "Pass these options through the config prop. Keep sensitive data out of event names and metadata.",
        rows: [
          [
            "enabled",
            "Browser instrumentation defaults to development. Enable explicitly for a dedicated test build.",
          ],
          ["maxEvents", "Live event limit. Defaults to 1,000."],
          [
            "allowedTracingOrigins",
            "Add trusted origins for automatic trace headers. Same-origin requests are included.",
          ],
          [
            "captureRequestBodies",
            "Off by default. Opt in only with test data.",
          ],
          [
            "captureRequestHeaders",
            "Off by default. Captured headers can contain credentials.",
          ],
          ...(current
            ? ([
                [
                  "devtools",
                  "Set true to render the panel outside the profiled tree. The older TraceoraDevtools child also works when this option is omitted.",
                ],
                [
                  "storageKey",
                  "Namespace tab preferences and history by project. Defaults to default.",
                ],
                [
                  "persistHistory",
                  "Set false to disable session history. The live timeline remains available.",
                ],
              ] as [string, string][])
            : []),
        ],
      },
      verify,
    ),
    pkg(
      "vite-plugin",
      "Vite plugin",
      "Add React lifecycle events and jump from an error frame to the source file in your editor.",
      install(
        ["vite-plugin"],
        "Complete the React quickstart first. Add the plugin as a development dependency to your Vite 5–8 project.",
        true,
      ),
      {
        id: "configure",
        title: "Configure Vite",
        text: "Place Traceora before the React plugin, restart Vite and open a page with a named function component. Check for mount and render events with useTraceora().getAll() in your component.",
        file: "vite.config.ts",
        code: `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { traceoraPlugin } from "@traceora/vite-plugin";

export default defineConfig(${current ? "" : "({ command }) => ("}{
  plugins: [${current ? "" : 'command === "serve" && '}traceoraPlugin(), react()],
}${current ? "" : ")"});`,
      },
      {
        id: "editor",
        title: "Open in editor",
        text: current
          ? "Select a local error frame, choose Auto or a preferred editor and press Open in editor. Auto reads the terminal that started Vite. A standalone shell may give no editor hints."
          : "Open in editor requires the DevTools panel. The console quickstart omits the panel due to a v0.5.0 render loop. For an existing panel, select an error with a local source frame. The plugin tries VS Code and Cursor. To prefer Cursor, start Vite with TRACEORA_EDITOR set to cursor.",
        file: "Terminal · macOS / Linux",
        code: "TRACEORA_EDITOR=cursor npm run dev",
        note: current
          ? 'TRACEORA_EDITOR takes priority over the tab picker, then the plugin’s editor option, terminal hints and fallback commands. Try traceoraPlugin({ editor: "zed" }) for a project preference.'
          : "The editor CLI must be available to the process running Vite. Restart the dev server after changing PATH or TRACEORA_EDITOR.",
      },
      {
        id: "coverage",
        title: "Check component coverage",
        text: "Use useComponentTrace manually for unsupported component shapes. If a component appears twice, check for a second hook or development Strict Mode. Keep the Vite server on a trusted local interface.",
      },
    ),
    pkg(
      "express",
      "Express",
      "Send events from Express 4 or 5 back to the browser that made the request.",
      install(
        ["express"],
        "Install the middleware alongside Express in your server package.",
      ),
      {
        id: "middleware",
        title: "Register middleware before routes",
        text: "Emit events inside the request handler while the trace context is active. Keep event names free of personal data.",
        file: "server.ts",
        code: `import express from "express";
import { traceora, emitTraceEvent } from "@traceora/express";

const app = express();
${current ? "app.use(traceora());" : 'if (process.env.NODE_ENV === "development") {\n  app.use(traceora());\n}'}

app.get("/api/users", (_req, res) => {
  emitTraceEvent({ type: "STATE_CHANGE", source: "Users API" });
  res.json([{ id: 1 }]);
});

app.listen(4000);`,
        note: current
          ? "Emit before sending the first headers. The response can carry up to 6,000 bytes of serialized events."
          : "Use res.json or res.send in this release. Responses that only use res.end bypass the send hook.",
      },
      origins,
      server,
    ),
    pkg(
      "node",
      "Node.js",
      "Collect events across async calls and measure Prisma or Mongoose operations inside a request.",
      install(
        ["node"],
        "Install in the Node.js server workspace. Use the same version as the Express or Next.js adapter.",
      ),
      {
        id: "context",
        title: "Read the active context",
        text: "Call this helper from a traced route. Express and Next.js create the AsyncLocalStorage context for you. Outside it, getTraceoraContext returns undefined and emitTraceEvent does nothing.",
        file: "users.ts",
        code: `import { emitTraceEvent, getTraceoraContext } from "@traceora/node";

export function usersLoaded(count: number) {
  emitTraceEvent({
    type: "STATE_CHANGE",
    source: "Users loaded",
    metadata: { count },
  });
  return getTraceoraContext()?.traceId;
}`,
      },
      {
        id: "prisma",
        title: "Measure Prisma queries",
        text: "With Prisma Client 5, extend the client once and use the extended instance in your handlers. Query arguments are excluded by default.",
        file: "db.ts",
        code: `import { PrismaClient } from "@prisma/client";
import { traceoraPrismaExtension } from "@traceora/node";

export const prisma = new PrismaClient().$extends(
  traceoraPrismaExtension()
);`,
      },
      {
        id: "mongoose",
        title: "Measure Mongoose queries",
        text: "On Mongoose 8, register the plugin before model compilation. Run a query inside a traced handler and check for DATABASE_QUERY with a duration.",
        file: "user.ts",
        code: `import { Schema, model } from "mongoose";
import { traceoraMongoosePlugin } from "@traceora/node";

const schema = new Schema({ name: String });
schema.plugin(traceoraMongoosePlugin);
export const User = model("User", schema);`,
        note: "Leave captureQueryArgs off when working with real data. Raw arguments and database errors may contain sensitive values.",
      },
    ),
    pkg(
      "next",
      "Next.js",
      "Connect App Router navigation, Route Handlers and server work using the Node.js runtime.",
      install(
        ["next", "react"],
        "Use Next.js 13–16 with React 18 or 19. Install the React adapter directly when importing useTrace in client components.",
      ),
      {
        id: "layout",
        title: "Wrap the root layout",
        text: current
          ? "Import the client provider through the /client entry point. It includes the error boundary and development panel. Keep the layout itself a Server Component."
          : "Create app/Providers.tsx with the client wrapper below, then wrap the children inside the body of app/layout.tsx with Providers. The v0.5.0 Next.js provider mounts a DevTools panel that can cause repeated renders, so use the React provider directly.",
        file: current ? "app/layout.tsx" : "app/Providers.tsx",
        code: current
          ? `import { TraceoraNextProvider } from "@traceora/next/client";

export default function RootLayout({
  children,
}: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <TraceoraNextProvider>{children}</TraceoraNextProvider>
      </body>
    </html>
  );
}`
          : `"use client";
import { TraceoraProvider } from "@traceora/react";

export default function Providers({
  children,
}: { children: React.ReactNode }) {
  return <TraceoraProvider>{children}</TraceoraProvider>;
}`,
      },
      {
        id: "handler",
        title: "Trace a Route Handler",
        text: "Import server functions from the main entry point. The client example below makes a request to this route.",
        file: "app/api/users/route.ts",
        code: `import { withTraceora, emitTraceEvent } from "@traceora/next";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function users() {
  emitTraceEvent({ type: "STATE_CHANGE", source: "Users API" });
  return Response.json([{ id: 1 }]);
}

export const GET = ${current ? "withTraceora(users);" : 'process.env.NODE_ENV === "development"\n  ? withTraceora(users)\n  : users;'}`,
      },
      {
        ...button,
        id: "client",
        title: "Call the route from a Client Component",
        text: "Render LoadUsers in a page below the provider. The client uses the same trace handle for the click and fetch.",
        file: "app/LoadUsers.tsx",
        code: '"use client";\n\n' + button.code,
      },
      {
        id: "actions",
        title: "Inspect Server Actions",
        text: "Wrap an async function with traceAction(name, action, onTrace). Use the optional callback to read the captured events on the server. A standalone action does not send a Route Handler response header.",
        file: "app/actions.ts",
        code: `"use server";\n\nimport { traceAction } from "@traceora/next";

const update = traceAction(
  "Update preferences",
  async (theme: string) => ({ theme }),
  events => console.info("Action event count", events.length)
);

export async function updateTheme(theme: string) {
  return update(theme);
}`,
      },
      server,
    ),
    pkg(
      "playwright",
      "Playwright",
      "Attach a JSON timeline to unexpected Playwright results and reopen the report in Traceora DevTools.",
      install(
        ["playwright"],
        "Install beside @playwright/test. Run against an instrumented app with the provider enabled for the test environment.",
        true,
      ),
      {
        id: "attach",
        title: "Capture a failed test",
        text: "Add the hook to a spec or shared fixture. It runs before the browser page is torn down. By default, a result matching the expected status is skipped.",
        file: "users.spec.ts",
        code: `import { test } from "@playwright/test";
import { attachTraceoraReport } from "@traceora/playwright";

test.afterEach(async ({ page }, testInfo) => {
  ${
    current
      ? "await attachTraceoraReport(page, testInfo, { maxEvents: 300 });"
      : `if (page.isClosed()) return;
  await attachTraceoraReport(page, {
    status: testInfo.status ?? null,
    expectedStatus: testInfo.expectedStatus,
    attach: testInfo.attach.bind(testInfo),
  }, { maxEvents: 300 });`
  }
});`,
      },
      {
        id: "review",
        title: "Check the attachment",
        text: "Temporarily set onlyOnFailure to false, visit the instrumented app and run a test. Inspect traceora-report.json in the Playwright HTML report. Download it to review the events in a JSON viewer or use Open report in the DevTools panel.",
        note: current
          ? "For multiple tabs, pass context.pages() in place of page. Reports are numbered by page position. Closed pages and empty buffers are skipped."
          : "The helper reads one open page at a time. A missing provider or empty event store produces no attachment.",
      },
    ),
    {
      slug: "devtools",
      group: "Guides",
      title: "DevTools",
      summary:
        "Inspect an interaction, follow the requests it triggered and reproduce a failure with a local mock.",
      sections: [
        {
          id: "inspect",
          title: "Read a trace",
          text: current
            ? "Clear the timeline, perform one action and select the network event. Look for a shared trace ID across the click, request, server work and response. Independent renders can happen close together without sharing a cause."
            : "Use the console example from Quickstart to compare events by trace ID. For a panel walkthrough, switch to the current release. The controls below describe an existing v0.5.0 panel.",
          note: current
            ? "Pause freezes the view while the live buffer continues recording. Resume to catch up. Search by route, source or trace ID."
            : "In v0.5.0, the React profiler can repeatedly record the panel’s own updates. Remove TraceoraDevtools if you see repeated renders. The current release isolates the panel.",
        },
        {
          id: "navigation",
          title: "Keep DevTools open across pages",
          text: current
            ? "Mount one provider above the router and set devtools to true. The panel remembers open state, position and filters within the same tab and origin. Preserve log keeps up to 200 recent event summaries in sessionStorage."
            : "Place the provider above the router to keep the same event buffer during client navigation. A full page reload resets the timeline in this version. The current release adds session history.",
          note: current
            ? "Choose a unique storageKey per app. Set persistHistory to false or uncheck Preserve log to drop saved history. Stored summaries omit bodies, state snapshots and stacks. Names and paths can still identify users."
            : undefined,
        },
        {
          id: "mock",
          title: "Mock a fetch response",
          text: current
            ? "Select a live fetch request, choose Mock, enter an HTTP status and valid JSON, then repeat the action. Matching uses method, origin and path, ignoring the query string. Use Remove mock or Clear mocks before checking the real server."
            : "Use Mock on a fetch request to try an alternate JSON response. This release simulates HTTP 200. Reload the page to clear in-memory mocks.",
        },
        {
          id: "replay",
          title: "Replay with care",
          text: current
            ? "Replay appears for complete same-origin requests with captureRequestBodies enabled. Confirm only if repeating the request is safe. Imported reports cannot replay requests or install mocks."
            : "Only replay safe requests in a development environment using disposable data. Repeating a write may change server state. Captured details can differ from the original request.",
        },
      ],
    },
    {
      slug: "state",
      group: "Guides",
      title: "State changes",
      summary:
        "Compare before and after values from Redux, Zustand or any store with getState and subscribe.",
      sections: [
        {
          id: "subscribe",
          title: "Subscribe to a store",
          text: "Select the smallest useful slice of state. This hook uses the React provider’s emitter and returns the cleanup callback directly to React.",
          file: "useCartTrace.ts",
          code: `import { useEffect } from "react";
import { useTraceora } from "@traceora/react";
import { instrumentStore } from "@traceora/core";
import { cartStore } from "./cartStore";

export function useCartTrace() {
  const emitter = useTraceora();
  useEffect(() => instrumentStore(cartStore, emitter, {
    name: "Cart",
    select: state => ({ count: state.items.length }),
  }), [emitter]);
}`,
        },
        {
          id: "selection",
          title: "Limit snapshot contents",
          text: 'Call the hook once near the application root. For nested fields that remain after selection, pass redactPaths such as ["customer.address"]. Prefer excluding the customer object entirely if you only need a count.',
        },
        {
          id: "compare",
          title: "Check a transition",
          text: "Add one item to the cart and open the Cart event. Compare metadata.prevState.count and metadata.nextState.count. If two events appear, check for both a store subscription and traceoraRedux or traceoraZustand middleware.",
        },
      ],
    },
    {
      slug: "reports",
      group: "Guides",
      title: "Reports and privacy",
      summary:
        "Save a reproducible bug report, review sensitive fields and reopen the timeline without running the original app flow.",
      sections: [
        {
          id: "save",
          title: "Review before sharing",
          text: current
            ? "Clear history and reproduce the bug with test data. Use the export control to review the JSON. Remove personal values from labels, error messages, URLs and metadata before saving. Open report loads the saved file in DevTools."
            : "Use the report helper below to capture events from the v0.5.0 quickstart without mounting the panel. Review the generated JSON before saving it. The DevTools panel can open a compatible report for offline inspection.",
          note: "Traceora sanitizes common sensitive keys. Free text, paths and application-specific fields can still contain secrets. Keep CI artifacts access-controlled.",
        },
        {
          id: "json",
          title: "Create a diagnostic report",
          text: "Pass events from your emitter. This example keeps the most recent 100 entries and adds a custom redaction key. Use parseDiagnosticReport to validate the file before inspecting events.",
          file: "report.ts",
          code: `import {
  createDiagnosticReport,
  parseDiagnosticReport,
  type EventEmitter,
} from "@traceora/core";

export function snapshot(emitter: EventEmitter) {
  const report = createDiagnosticReport(emitter.getAll(), {
    maxEvents: 100,
    redactKeys: ["customerName"],
  });
  return parseDiagnosticReport(JSON.stringify(report));
}`,
        },
        {
          id: "limits",
          title: "Understand the file format",
          text: "The JSON format is traceora-report, version 1. Its schema version is independent of the package version. The default export limit is 1,000 events.",
          rows: [
            ["createdAt", "ISO timestamp for the report."],
            ["eventCount", "Number of events included after applying limits."],
            [
              "events",
              current
                ? "Up to 5,000 events. Imports reject duplicate IDs and JSON larger than 2 MiB."
                : "Imports accept up to 5,000 events with an ID, type and timestamp.",
            ],
          ],
        },
      ],
    },
    {
      slug: "performance",
      group: "Guides",
      title: "Performance and OTel",
      summary:
        "Investigate slow renders, network requests and database calls, then convert events to OpenTelemetry spans.",
      sections: [
        {
          id: "findings",
          title: "Read performance findings",
          text: "Call analyzeTracePerformance(emitter.getAll()) and follow each finding’s eventIds. Reproduce with a smaller action to isolate the delay. Network time can already include database time.",
          rows: [
            ["Database", "Query duration of at least 500 ms."],
            ["Network", "Response duration of at least 1,000 ms."],
            [
              "React",
              "Mount or render duration of at least 16 ms, or 10 renders from one source within a second.",
            ],
          ],
        },
        {
          id: "spans",
          title: "Convert events to spans",
          text: "toOpenTelemetrySpans returns span data in memory. Use fromOpenTelemetrySpans for the reverse conversion. To stream batches, supply your own sink and dispose the subscription on teardown.",
          file: "telemetry.ts",
          code: `import {
  attachOpenTelemetryExporter,
  toOpenTelemetrySpans,
  type EventEmitter,
} from "@traceora/core";

export function observe(emitter: EventEmitter) {
  const previous = toOpenTelemetrySpans(emitter.getAll());
  const exporter = attachOpenTelemetryExporter(
    emitter,
    spans => console.info("Batch size", spans.length),
    { batchSize: 25 }
  );
  return { previous, stop: () => exporter.dispose() };
}`,
          note: "The adapter handles conversion and batching. You choose the SDK or transport, credentials and destination. Review event content before forwarding it.",
        },
      ],
    },
    {
      slug: "troubleshooting",
      group: "Reference",
      title: "Troubleshooting",
      summary:
        "Check missing events, editor launches, duplicate renders and requests that lose their trace ID.",
      sections: [
        {
          id: "panel",
          title: "The panel is missing",
          text: current
            ? "Confirm enabled and devtools are true in your local app, or mount TraceoraDevtools as a child with devtools omitted. Keep the provider above the router. If a reload drops history, check storageKey, Preserve log and browser storage permissions."
            : "The v0.5.0 quickstart uses the console to avoid repeated panel renders. Run in development on localhost or HTTPS for Web Crypto. Switch to the current release for the isolated panel.",
        },
        {
          id: "requests",
          title: "Server events are missing",
          text: "Check the request ID header first. If it is present, check that middleware runs before the route and emits before the response. If X-Traceora-Events is visible in the Network tab only, verify CORS exposes the header to JavaScript.",
          note: "A request without an explicit trace handle can have its own ID. Use the same handle for every request that belongs to the interaction.",
        },
        {
          id: "editor",
          title: "Open in editor launches the wrong app",
          text: "Restart Vite from the intended editor’s terminal. Check TRACEORA_EDITOR in the server environment and verify that the editor CLI can open a file. Use a local source frame inside the project with the Vite plugin active.",
        },
        {
          id: "duplicates",
          title: "Events appear twice",
          text: "React Strict Mode can repeat effects in development. Check for duplicate providers, duplicate core copies and manual hooks on components already instrumented by the Vite plugin.",
        },
      ],
    },
    {
      slug: "releases",
      group: "Reference",
      title: "Versions",
      summary: "Check which versions of Traceora are covered by these guides.",
      sections: [
        {
          id: "packages",
          title: "Package versions",
          text:
            "The current npm guides cover v" +
            releaseVersion +
            ". Use the version menu to switch between v1 and earlier releases.",
          rows: packages
            .filter(
              (p) => edition === "stable" || !["cli", "mcp"].includes(p.slug),
            )
            .map((p) => [p.name, "v" + version]),
        },
        {
          id: "changes",
          title:
            edition === "stable"
              ? "What changed in v1.0.0"
              : "Changes introduced in v0.5.1",
          text:
            edition === "stable"
              ? "Trace synchronous actions automatically, inspect network and store activity and use a paired collector for late server work. The CLI registers assistants and the MCP server exposes eight read-only tools. Existing explicit traces and format 1 reports remain supported."
              : "The React panel moves outside the profiled tree and restores session history. Vite adds editor detection. Browser requests respect tracing origins, and server adapters default to development only. The Playwright helper accepts multiple tabs.",
          note: "When upgrading, keep a stable provider above the router. Pick a project storageKey. On dedicated test servers, enable the adapters explicitly. Keep request capture disabled unless needed.",
        },
        {
          id: "check",
          title: "Confirm the registry version",
          text: "Compare the npm latest tag with your installed packages.",
          file: "Terminal",
          code: "npm view @traceora/core version\nnpm ls @traceora/core @traceora/react",
        },
      ],
    },
  ];

  if (edition !== "stable") return topics;
  for (const guide of workflows) {
    const existing = topics.find((t) => t.slug === guide.slug);
    if (existing) {
      existing.sections.push(...guide.sections);
      continue;
    }
    if (guide.slug === "cli" || guide.slug === "mcp") {
      const cli = guide.slug === "cli";
      topics.splice(
        topics.findIndex((t) => t.group === "Guides"),
        0,
        {
          ...guide,
          group: "Packages",
          sections: [
            install(
              cli ? ["cli"] : ["cli", "mcp"],
              cli
                ? "Install in your application with Node 22.13+. The CLI includes the MCP runtime."
                : "Use Node 22.13+. Install both for direct access to the server binaries and guided setup.",
              true,
            ),
            ...guide.sections,
          ],
        },
      );
    } else if (guide.slug === "checkout") topics.splice(2, 0, guide);
    else topics.push(guide);
  }
  return topics;
}
