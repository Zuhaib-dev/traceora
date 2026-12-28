# Automatic tracing in local v1 development

Set `autoTrace: true` in the React provider config or pass it to an enabled `createTraceRuntime`. Leave it off to keep the 0.5.2 interaction model. In the Vite playground, compare **Checkout** (explicit) with **Auto checkout** (ordinary fetch). The legacy route omits automatic tracing.

## What a trace means

- One trusted button or link activation can own multiple synchronous fetches, XHR sends and History API changes. Keyboard activation uses the native click. A submit button and its form submission share an action. Nested icons and text do not generate extra actions.
- The first observed operation creates the action if needed. Start an explicit trace before doing work to supply your own name. Supplied trace headers take precedence for their request. Existing events are never relabeled retroactively.
- An ordinary request outside an observed action has its own background trace, even when another request is still pending. This includes independent polling and later timer callbacks. Keep a handle and use `trace.fetch` after an await when you know the relationship.
- After the first traced operation, a microtask closes automatic attribution for that event. A subsequent listener may therefore start independent work. If the first operation itself follows an immediately resolved promise, Chromium can still expose the original event and the operation may be grouped with that action. Treat automatic attribution as best effort across asynchronous boundaries.
- Changes to the URL through pushState, replaceState, back/forward or hash navigation record the navigation type. Identical URLs are skipped. Full document loads start a fresh runtime. Saved history does not carry active context across pages.
- Attribution requires the browser to expose the active native event during the listener. When the event cannot be identified, request tracing still works independently. Traceora does not patch promises, timers or application listeners.

## Privacy and transport

The action observer uses fixed labels. It ignores the DevTools host, editable regions, text inputs, disabled controls, synthetic clicks and subtrees marked with `data-traceora-ignore`. That marker excludes action capture only. Network instrumentation still runs, including any body or header capture you separately enabled. Automatic route records omit URLs and history state. Review network paths and explicit labels before sharing.

The standard [request header configuration](phase-1.md#request-identity) remains optional. The playground exercises browser-to-Express correlation without a collector. No service, account or model key is required.
