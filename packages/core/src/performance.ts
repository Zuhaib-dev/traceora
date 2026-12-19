import { EventEmitter } from "./EventEmitter";
import { TraceEvent } from "./types";

export class PerformanceMonitor {
  private emitter: EventEmitter;
  private renderCounts: Record<string, number[]> = {};
  private requestHistory: { url: string; method: string; timestamp: number }[] =
    [];

  constructor(emitter: EventEmitter) {
    this.emitter = emitter;
    this.unsubscribe = this.emitter.subscribe(this.handleEvent.bind(this));
  }

  private unsubscribe: () => void;

  dispose() {
    this.unsubscribe();
  }

  private handleEvent(event: TraceEvent) {
    if (event.id === "__traceora_clear__") {
      this.renderCounts = {};
      this.requestHistory = [];
      return;
    }
    if (event.type === "COMPONENT_RENDER") {
      this.checkExcessiveRendering(event);
    }

    if (event.type === "NETWORK_REQUEST") {
      this.checkDuplicateRequests(event);
    }
  }

  private checkExcessiveRendering(event: TraceEvent) {
    const component = event.source || "UnknownComponent";
    const now = performance.now();

    if (!this.renderCounts[component]) {
      this.renderCounts[component] = [];
    }

    // Keep only renders within the last 1 second
    this.renderCounts[component] = this.renderCounts[component].filter(
      (t) => now - t < 1000,
    );
    this.renderCounts[component].push(now);

    // If a component renders more than 5 times in 1 second, flag it!
    if (this.renderCounts[component].length > 5) {
      // Clear to avoid spamming the warning
      this.renderCounts[component] = [];

      this.emitter.emit({
        type: "PERFORMANCE_WARNING",
        source: "PerformanceMonitor",
        metadata: {
          issue: "Excessive Rendering",
          component,
          message: `<${component} /> rendered >5 times in 1 second. Check for useEffect loops or unstable object props.`,
        },
      });
    }
  }

  private checkDuplicateRequests(event: TraceEvent) {
    const { url, method } = event.metadata || {};
    if (
      !url ||
      !method ||
      event.metadata?.hasQuery ||
      !["GET", "HEAD"].includes(String(method).toUpperCase())
    )
      return;

    const now = performance.now();

    // Clear old history (> 500ms)
    this.requestHistory = this.requestHistory.filter(
      (req) => now - req.timestamp < 500,
    );

    const isDuplicate = this.requestHistory.some(
      (req) => req.url === url && req.method === method,
    );

    if (isDuplicate) {
      this.emitter.emit({
        type: "PERFORMANCE_WARNING",
        source: "PerformanceMonitor",
        metadata: {
          issue: "Duplicate Request",
          message: `Identical ${method} request to ${url} triggered within 500ms. Consider caching or debouncing.`,
          url,
          method,
        },
      });
    } else {
      this.requestHistory.push({
        url: url as string,
        method: method as string,
        timestamp: now,
      });
    }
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
