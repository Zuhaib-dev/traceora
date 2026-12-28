import { AsyncLocalStorage } from "node:async_hooks";
import { TraceEvent, projectTraceEvent } from "@traceora/core";

export interface TraceoraServerOptions {
  enabled?: boolean;
  allowedOrigins?: string[];
  producer?: () => (event: TraceEvent) => void;
}

export function requestPublisher(
  options: TraceoraServerOptions,
  requestId?: string,
) {
  if (!requestId) return;
  try {
    return options.producer?.();
  } catch {
    return;
  }
}

export function serverTraceId(
  id: unknown,
  origin: string | undefined,
  options: TraceoraServerOptions,
) {
  if (!(options.enabled ?? process.env.NODE_ENV === "development")) return;
  if (
    origin &&
    options.allowedOrigins &&
    !options.allowedOrigins.includes(origin)
  )
    return;
  return serverRequestId(id);
}

export function serverRequestId(id: unknown) {
  if (typeof id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(id)) return id;
}

export interface TraceoraContext {
  traceId: string;
  requestId?: string;
  events: TraceEvent[];
  publish?: (event: TraceEvent) => void;
}

export const asyncLocalStorage = new AsyncLocalStorage<TraceoraContext>();

/**
 * Get the current Traceora context for the active HTTP request.
 */
export function getTraceoraContext(): TraceoraContext | undefined {
  return asyncLocalStorage.getStore();
}

/**
 * Pushes a backend event into the current request's trace.
 * If there is no active trace (e.g. out of bounds), this is a no-op.
 */
export function emitTraceEvent(
  event: Omit<TraceEvent, "id" | "traceId" | "timestamp">,
) {
  const context = getTraceoraContext();
  if (!context) return; // No active request context

  context.events.push(
    projectTraceEvent(
      {
        ...event,
        parentId: event.parentId ?? context.requestId,
        id: crypto.randomUUID(),
        traceId: context.traceId,
        timestamp: Date.now(),
      },
      "live",
    ),
  );
  try {
    context.publish?.(context.events[context.events.length - 1]);
  } catch {
    /* Optional telemetry must never break the application. */
  }
  if (context.events.length > 100) context.events.shift();
}

export function serializeTraceEvents(events: TraceEvent[], maxBytes = 6000) {
  // Headers must be ASCII even when an event includes non-Latin text.
  const included: string[] = [];
  let size = 2;
  for (const event of events.slice(-100).reverse()) {
    const json = JSON.stringify(projectTraceEvent(event, "header")).replace(
      /[^\x20-\x7e]/g,
      (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"),
    );
    const cost = json.length + (included.length ? 1 : 0);
    if (size + cost > maxBytes) continue;
    included.push(json);
    size += cost;
  }
  return "[" + included.reverse().join(",") + "]";
}
