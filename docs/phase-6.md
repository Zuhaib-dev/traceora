# Phase 6 · Inspectors

Choose an inspector view beside search to focus database operations, console output, renders or Web Vitals within a trace. The waterfall retains the surrounding work. Pin one group, then open another group or a saved report to compare duration, event count and HTTP status. Unpin or clear to discard the comparison.

## Network

Select a fetch or XHR step to inspect its matching request and outcome. Traceora uses the request ID for this match. A response that hasn't been recorded is shown as missing. Only live fetch requests have mock controls. The presets include success, rate limiting, unavailability and simulated offline failure. Delay is capped at 30 seconds. Mocks cover the method, origin and exact path across query variants. Remove them before testing a real response.

The provider options below default to off. The local React example enables both on its sample data.

- `captureRequestBodies` enables limited request inspection and confirmed replay of eligible same-origin fetch requests. Query strings, unavailable bodies and transformed inputs disable replay. Replay sends a new request with the captured method, body and content type. Browser credentials may apply. Custom headers are omitted and redirects fail.
- `captureResponseBodies` enables a live preview of same-origin JSON and plain text with a declared size up to 8 KiB. Unknown lengths, encoded responses, opaque responses and unsupported types are skipped. Fetch reads a clone with a timeout. XHR requires accessible text. Up to 2,048 characters are displayed after sanitization. Free text can contain sensitive data. Leave this off for private endpoints.

## Renders and sharing

Call `useComponentTrace("Cart", props)` to compare shallow prop identities across commits. Only changed names are recorded, up to 50. Automatic instrumentation omits props. A change alone doesn't establish the cause of a render.

Review and export defaults to JSON. Choose Markdown for a group summary suitable for an issue. Switching back to JSON restores your reviewed JSON draft. Markdown edits apply only to the Markdown download. Only JSON can be reopened. Response previews and live request capabilities stay outside serialized events.
