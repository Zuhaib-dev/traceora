import {
  serverTraceId,
  serverRequestId,
  requestPublisher,
  TraceoraServerOptions,
  asyncLocalStorage,
  TraceoraContext,
  emitTraceEvent,
  traceoraPrismaExtension,
  traceoraMongoosePlugin,
  serializeTraceEvents,
} from "@traceora/node";
import type { TraceEvent } from "@traceora/core";

export { emitTraceEvent, traceoraPrismaExtension, traceoraMongoosePlugin };

/**
 * Wraps a Next.js API Route handler to trace it and inject backend events.
 */
export function withTraceora<Req extends Request, Args extends unknown[]>(
  handler: (req: Req, ...args: Args) => Response | Promise<Response>,
  options: TraceoraServerOptions = {},
): (req: Req, ...args: Args) => Promise<Response> {
  return async function (req: Req, ...args: Args) {
    const traceId = serverTraceId(
      req.headers.get("x-traceora-traceid"),
      req.headers.get("origin") ?? undefined,
      options,
    );
    if (!traceId) {
      return await handler(req, ...args);
    }

    const requestId = serverRequestId(req.headers.get("x-traceora-requestid"));
    const context: TraceoraContext = {
      traceId,
      requestId,
      events: [],
      publish: requestPublisher(options, requestId),
    };

    return asyncLocalStorage.run(context, async () => {
      const response: Response = await handler(req, ...args);

      if (context.events.length) {
        try {
          // Preserve Next's internal response symbols for redirects and rewrites.
          if (context.requestId)
            response.headers.set("X-Traceora-RequestId", context.requestId);
          response.headers.set("Cache-Control", "private, no-store");
          response.headers.set(
            "X-Traceora-Events",
            serializeTraceEvents(context.events),
          );
        } catch {
          /* Some platform responses have immutable headers. */
        }
      }
      return response;
    });
  };
}

/**
 * Wraps a Next.js Server Action to automatically trace its execution.
 */
export function traceAction<T extends (...args: any[]) => any>(
  actionName: string,
  action: T,
  onTrace?: (events: TraceEvent[]) => void,
): T {
  return (async (...args: Parameters<T>) => {
    if (
      process.env.NODE_ENV === "production" &&
      !asyncLocalStorage.getStore() &&
      !onTrace
    )
      return action(...args);
    const context = asyncLocalStorage.getStore() ?? {
      traceId: `trace_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
      events: [],
    };
    return asyncLocalStorage.run(context, async () => {
      const startTime = performance.now();
      emitTraceEvent({
        type: "USER_INTERACTION",
        source: `Server Action: ${actionName}`,
        metadata: { action: actionName },
      });
      try {
        const result = await action(...args);
        emitTraceEvent({
          type: "SERVER_ACTION",
          source: actionName,
          duration: performance.now() - startTime,
          metadata: { status: "success" },
        });
        return result;
      } catch (error) {
        emitTraceEvent({
          type: "SERVER_ACTION",
          source: actionName,
          duration: performance.now() - startTime,
          metadata: {
            status: "error",
            error: error instanceof Error ? error.message : String(error),
          },
        });
        throw error;
      } finally {
        try {
          onTrace?.(context.events.slice());
        } catch (error) {
          console.error("[Traceora] onTrace callback failed", error);
        }
      }
    });
  }) as T;
}
