# Phase 4 ‒ Insights

In the local v1 workspace, open **Perf** after **Auto checkout** or **Render burst**. Search for a rule, severity, confidence, or matching event. Select a finding to inspect its evidence. Use the evidence menu for individual observations. **Mute rule** hides that rule until restore or reload. Muting never changes the event log, report, or other clients. Ordinary renders remain in **React**.

The same analyzer works on live events, imported format 1 reports and collector summaries. Type `insights` in the [local collector](phase-3.md) terminal for the latest 20 findings, including evidence that arrived after HTTP headers. The collector and browser can have different retained events. A finding only uses evidence in its input. No external AI service is involved.

## Defaults

| Rule ID             | Evidence                                                                                                                     | Interpretation                                                                                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| failed-request      | Transport failure or HTTP status 400 and above                                                                               | A failed attempt can be handled by the application. Aborted requests and mocks are excluded.                                                                                                |
| slow-request        | Completed request lasting at least 1,000 ms                                                                                  | Compare browser and server measurements separately.                                                                                                                                         |
| slow-query          | Database operation lasting at least 500 ms                                                                                   | Inspect the query plan before optimizing.                                                                                                                                                   |
| long-render         | Profiler measurement of at least 16 ms                                                                                       | The hook's elapsed time until commit is excluded.                                                                                                                                           |
| frequent-render     | At least ten update commits in a rolling second                                                                              | Shows the busiest window per instance. Legacy name-only evidence is inferred. Mounts and Strict Mode effect replays do not count as updates.                                                |
| duplicate-get       | Matching GETs start less than 500 ms apart while the first has no observed completion                                        | Inferred. Requires the same action for traced requests. Query strings, background polls, marked retries and known cancellations are excluded. Headers and response equivalence are unknown. |
| n-plus-one          | A list of at least three results followed by at least three matching single-record lookups within one request                | Inferred. Prisma and Mongoose compare the model, operation and filter key names locally. Matching shapes cannot prove that a loop or relation caused the reads.                             |
| sequential-requests | Three or more distinct successful sibling GETs with no overlap, gaps of at most 100 ms and a total span of at least 1,000 ms | Inferred. Dependencies may require the observed ordering.                                                                                                                                   |

The analyzer uses opaque endpoint, instance and lookup identifiers. It does not need raw SQL or argument capture. Shared summaries include these structural tokens and list sizes. Use opaque event and trace IDs. Some older reports lack enough evidence for the newer rules.

## Configuration

Pass `insights` to the React provider config, or pass the same options to `analyzeInsights` or `collector.insights`. Options are local to the reader.

```ts
import { analyzeInsights, type InsightOptions } from "@traceora/core";

const insights: InsightOptions = {
  slowRequestMs: 1500,
  slowQueryMs: 600,
  longRenderMs: 20,
  renderCount: 12,
  duplicateWindowMs: 350,
  sequentialMs: 1200,
  disabled: ["duplicate-get"],
};

const findings = analyzeInsights(events, insights);
```

Pass one session generation at a time. For scoped results, pass a structured trace snapshot directly or provide `{ projectId, sessionId, generation }` as the third argument for an event array. Each result supplies a rule ID and version, scope, trace ID, evidence IDs, confidence, severity, observed time range, occurrence count and suggested next step. Untraced groups use the first evidence ID as a local trace reference. Thresholds are inclusive for durations. The render and duplicate windows exclude the exact upper boundary.

The runtime derives findings on demand. It no longer writes synthetic warning events into the live store. The legacy `analyzeTracePerformance` result shape is still available. Explicitly constructed `PerformanceMonitor` instances continue to emit compatibility warnings for frequent renders and duplicate GETs using the new thresholds. These warnings are excluded from analysis.
