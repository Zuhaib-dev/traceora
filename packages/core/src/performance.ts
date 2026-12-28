import { EventEmitter } from "./EventEmitter";
import { analyzeInsights, type InsightOptions } from "./insights";
import type { TraceEvent } from "./types";

/** Compatibility adapter for callers explicitly subscribing to legacy warnings.
 * The runtime and panel derive findings without writing them into the timeline. */
export class PerformanceMonitor {
  private unsubscribe: () => void;
  constructor(emitter: EventEmitter, options: InsightOptions = {}) {
    let recent: TraceEvent[] = [];
    const warned = new Map<string, string>();
    this.unsubscribe = emitter.subscribeChanges((change) => {
      if (change.type === "clear") {
        recent = [];
        warned.clear();
        return;
      }
      const e = change.event;
      if (
        ![
          "NETWORK_REQUEST",
          "NETWORK_RESPONSE",
          "NETWORK_ERROR",
          "COMPONENT_RENDER",
        ].includes(e.type)
      )
        return;
      const windowMs = Math.max(1000, options.duplicateWindowMs ?? 500);
      recent = recent.filter(
        (row) =>
          row.timestamp > e.timestamp - windowMs &&
          row.id !== change.evicted?.id,
      );
      recent.push(e);
      if (recent.length > 1000) recent.shift();
      if (e.type !== "NETWORK_REQUEST" && e.type !== "COMPONENT_RENDER") return;
      for (const f of analyzeInsights(recent, options)) {
        if (
          !f.evidenceIds.includes(e.id) ||
          !["frequent-render", "duplicate-get"].includes(f.ruleId)
        )
          continue;
        const key = JSON.stringify([
          f.ruleId,
          e.traceId,
          e.metadata?.instanceId ?? e.source,
        ]);
        if (warned.get(key) === f.evidenceIds[0]) continue;
        if (warned.size >= 1000) warned.delete(warned.keys().next().value!);
        warned.set(key, f.evidenceIds[0]);
        emitter.emit({
          type: "PERFORMANCE_WARNING",
          source: "PerformanceMonitor",
          metadata: {
            issue:
              f.ruleId === "frequent-render"
                ? "Excessive Rendering"
                : "Duplicate Request",
            component: e.source,
            url: e.metadata?.url,
            method: e.metadata?.method,
            message: f.detail,
            ruleId: f.ruleId,
            evidenceIds: f.evidenceIds,
          },
        });
      }
    });
  }
  dispose() {
    this.unsubscribe();
  }
}

export function setupWebVitals(emitter: EventEmitter) {
  if (typeof window === "undefined") return;

  webVitalsSubscribers.add(emitter);
  if (!webVitalsSetup) {
    webVitalsSetup = true;
    import("web-vitals")
      .then(({ onCLS, onLCP, onINP, onTTFB, onFCP }) => {
        const emitVital = (metric: any) => {
          let ratingColor = "#51cf66";
          if (metric.rating === "needs-improvement") ratingColor = "#fcc419";
          if (metric.rating === "poor") ratingColor = "#ff6b6b";
          webVitalsSubscribers.forEach((subscriber) =>
            subscriber.emit({
              type: "WEB_VITALS",
              source: "web-vitals",
              metadata: {
                name: metric.name,
                value: Math.round(metric.value * 100) / 100,
                rating: metric.rating,
                delta: Math.round(metric.delta * 100) / 100,
                id: metric.id,
                ratingColor,
              },
            }),
          );
        };
        onCLS(emitVital);
        onLCP(emitVital);
        onINP(emitVital);
        onTTFB(emitVital);
        onFCP(emitVital);
      })
      .catch(() => {
        webVitalsSetup = false;
      });
  }
  return () => webVitalsSubscribers.delete(emitter);
}

const webVitalsSubscribers = new Set<EventEmitter>();
let webVitalsSetup = false;
