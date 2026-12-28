# Phase 5 · DevTools workspace

This guide describes the local v1 development branch. The published 0.5.2 packages and report format are unchanged.

## Inspect a failed request

1. Open Traceora and choose **Network**. Use **Open report** to try the [0.5.2 checkout fixture](../compatibility/0.5.2/checkout.json) without running an API server.
2. Search for `method:POST status:4xx`. A GET failure and a successful POST in the same trace cannot satisfy that combination.
3. Select Checkout, then select a step in the waterfall. Use **Copy event JSON** to copy the selected event. Review the data for private information before sharing it.
4. Choose **Go live** to return to the browser session. Imported reports cannot launch an editor, replay requests, or edit mocks.

Free text matches a case-insensitive phrase in event labels, IDs, sources and selected metadata. Use `trace:012345` for part of a trace ID, `id:evt_3` for an exact event ID, `type:DATABASE_QUERY` for a type, or `status:400` for an HTTP response. Results are groups. The default detail is the group's primary event, often the failure.

## Arrange the panel

In **Panel settings**, choose floating, left, right or bottom placement. Drag the brand to move a floating panel. Drag the top or side grip to resize it, or use the divider between the event list and details. Below 620 CSS pixels wide, the panel shows one pane at a time. Use **Back to events** to return to the list.

Dark is the default. Light and system themes are available. Layout, theme, the active category and open state use the existing tab session key. Set a distinct provider `storageKey` for projects sharing one origin. Search text and imported reports stay in memory. **Reset layout** keeps your selected theme.

| While focus is in DevTools               | Action                                                                                              |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------- |
| / or Ctrl/Cmd + K                        | Focus search outside text editing                                                                   |
| Down or Enter in search                  | Focus a result                                                                                      |
| Up, Down, Page Up, Page Down, Home, End  | Navigate groups or waterfall steps                                                                  |
| Enter or Space on a row                  | Inspect the focused item                                                                            |
| Arrow keys, Home, End on a resize handle | Change size or jump to a limit                                                                      |
| Escape                                   | Exit review, dismiss settings, return from mobile detail, clear a focused search or close the panel |

## Control recording

- **Pause timeline** freezes the view. Recording continues. Resume reads the retained events, so older events may have been evicted.
- **Stop capture** in settings stops this browser emitter until restarted or the provider is remounted. New fetch and XHR requests bypass Traceora's tracing and mocks. Existing requests, queued deliveries, and independent server producers can still finish. This control does not revoke a collector connection.
- **Clear history** clears the browser event store and saved summaries. Use the connection controls for collector revocation.

The lazy React panel uses the browser store's paged cursor and change notifications. It reads new events in batches of 512, reconciles evictions and resets after a clear. Grouping and performance analysis still run over the retained snapshot. The event list and waterfall mount only a window of rows. Collector-only events that arrive after response headers remain available through the collector. The panel does not acquire collector read permissions.

## Verification

From the repository root run `pnpm build`, `pnpm test`, `pnpm --filter react-vite build` and `pnpm test:e2e`. The [workspace browser tests](../e2e/workspace.spec.ts) exercise a 5,000-group report, a 1,000-event waterfall, mobile focus, dock persistence and capture controls.
