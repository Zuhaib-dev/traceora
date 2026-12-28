# Structured trace snapshots

Phase 1.2 adds opt-in readers to the local development build of `@traceora/core`. Existing emitters, store subscriptions, HTTP headers, report format 1 and React DevTools keep their 0.5.2 behavior. Structured event schema version 1 is independent of the diagnostic report version.

## Reading data

- For a 0.5.2 report, call `parseDiagnosticReport` first. Pass its events and a `TraceProducer` with runtime `legacy` to `readLegacyTraces`. Use one producer per original recording. The array position supplies the sequence. Untraced events remain separate. A legacy network-generated interaction is recognized by its method, URL and generated label. An explicit interaction with identical fields is indistinguishable.
- For new records, pass one `TraceDescriptor` and its nonempty set of `StructuredTraceEvent` records to `buildTraceSnapshot`. Keep the original descriptor and rebuild with additional events when late data arrives. The reader owns no timers, storage or network connections.
- Use `isTraceProducer`, `isTraceDescriptor`, `isStructuredTraceEvent` and `isTraceFinding` to check individual record shapes. The snapshot builder additionally checks relationships and lifecycles. Conflicting identities, duplicate transitions, mixed scopes and ancestry cycles throw. Handle validation errors at the ingestion boundary.
- These APIs expect bounded input. They apply existing Traceora sanitization to snapshot labels, sources and metadata. A project ID identifies a scope and grants no access. Import authorization, retention and any further disclosure policy belong to the caller.

## Identity and time

A snapshot covers one project, session, clear generation and trace. Event IDs and span IDs must each be unique within that scope. Sequence numbers are unique per producer within the snapshot. Preserve producer, event ID and sequence on redelivery. Identical sanitized deliveries collapse. Use a fresh producer when a clock or sequence restarts.

An event's `parentId` refers to another event. Each request attempt has its own span ID. Use a start and a later finish from the same producer, or a single complete observation timestamped at completion. Only confirmed links create span parents. Set `includeInferred` to false to omit inferred links. An operation can fail while the enclosing trace succeeds. The descriptor supplies the trace outcome, which defaults to unknown.

Wall timestamps determine display order and observation bounds. Elapsed time comes from monotonic readings from the same producer, falling back to an explicit duration. Without either, duration stays unknown. For a live snapshot, pass `clocks` keyed by producer ID in monotonic milliseconds. A started span stays running until its age reaches `idleMs` (default 30 seconds). Without a usable clock, an open span is incomplete.

Inspect `gaps` for missing starts, finishes, parents or evidence, plus declared truncation, eviction and disconnects. An orphan finish stays in the event list without fabricating a span. Legacy responses require an explicit request parent. Ambiguous generic network failures cannot establish cancellation without an abort marker.

See the [structured model tests](../packages/core/test/tracing.test.ts) and [legacy compatibility cases](../packages/core/test/legacy-tracing.test.ts) for examples.
