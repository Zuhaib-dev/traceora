# Core changes after 0.5.2

These notes describe local v1 development. See the [snapshot reader](structured-tracing.md) for the structured data model.

## Privacy boundaries

Live inspection retains sanitized labels and developer-supplied metadata. The browser can explicitly capture headers or request bodies. History keeps bounded summaries and simple labels, omitting URLs, stack data, snapshots and payloads. Clear history when switching projects and use a distinct storage key per application. Never put customer data into labels or IDs.

Use `projectTraceEvent` at a destination boundary. New diagnostic exports, including Playwright reports, and OpenTelemetry spans use structural metadata such as timings, method and status. Most labels and all arbitrary metadata, including request bodies, state, database arguments and stack frames, are omitted. The collector and MCP projections are policies only. No collector or MCP server runs. IDs are preserved for correlation and must be opaque.

Opening an old format 1 report keeps sanitized details for local review. Re-exporting through the report creator applies the new restrictions. Review any manual edits before sharing. The development HTTP response header still carries sanitized source labels and server errors to the browser. Use it only with trusted development clients. String masking cannot recognize every secret.

Redux records the action type without its payload. Generic store subscriptions omit state values by default. Provide a narrow selector to inspect values locally. The older nonempty redactPaths option retains legacy snapshot behavior for compatibility.

## Bounded storage

EventStore keeps the most recent events in insertion order. Treat recorded events as immutable. getAll still returns a separate array. getById returns the latest retained match, getTrace returns retained rows in order, and getInteractionId returns the earliest retained interaction. Eviction removes stale indexes.

Read incrementally with readPage and pass its next cursor back to the same store. missed counts overwritten rows since the cursor. reset indicates a clear, which invalidates older offsets and resets dropped. subscribeChanges receives add and clear notifications separately. Legacy emitter subscribers still receive the clear sentinel.

## Browser runtime

Use createTraceRuntime with enabled set to true, then call connect in the browser and retain its release function. Release each connection on unmount. The last release disposes instrumentation. A later connection can resume the same session. The standalone runtime defaults to disabled.

React retains the development default. Nested providers inherit their outer provider's session and policy. Independent roots queue for ownership of document globals, so only one captures browser instrumentation at a time. Give separate projects distinct storageKey values. Changing capture rules recreates the runtime.

## Request identity

Set `propagateRequestId: true` on the runtime or React provider to send each browser request event ID in `X-Traceora-RequestId`. This is off by default. For trusted cross-origin development servers, configure allowedTracingOrigins, allow both Traceora ID request headers and expose X-Traceora-RequestId and X-Traceora-Events on responses. Standalone trace handles without instrumentation only add trace IDs for same-origin browser requests.

Express and Next validate request IDs inside an enabled trace. Node uses the ID as the default parent for server events, preserving explicit child links. Responses with events echo a valid request ID. A mismatched echo discards the telemetry while leaving the application response intact. With older servers, parentless events attach to the request that received the response. IDs only correlate work and grant no access.

The browser suite runs the playground's explicit checkout through Express, searches the error and reopens a report. A second fixture delays that checkout until an ordinary fetch checkout and a poll finish. Each request keeps its own server events. Automatic click attribution is a separate Phase 2 task.
