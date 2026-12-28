import type { RequestHandler } from "express";
import {
  asyncLocalStorage,
  serverTraceId,
  serverRequestId,
  requestPublisher,
  serializeTraceEvents,
  TraceoraContext,
  TraceoraServerOptions,
} from "@traceora/node";

export function traceora(options: TraceoraServerOptions = {}): RequestHandler {
  return (req, res, next) => {
    const traceId = serverTraceId(
      req.headers["x-traceora-traceid"],
      req.headers.origin,
      options,
    );
    if (!traceId) return next();
    const requestId = serverRequestId(req.headers["x-traceora-requestid"]);
    const context: TraceoraContext = {
      traceId,
      requestId,
      events: [],
      publish: requestPublisher(options, requestId),
    };
    // Node's first header commit covers json, end, explicit writeHead and streams.
    const writeHead = res.writeHead;
    res.writeHead = function (
      this: typeof res,
      ...args: Parameters<typeof writeHead>
    ) {
      res.writeHead = writeHead;
      if (!res.headersSent && context.events.length) {
        try {
          if (context.requestId)
            res.setHeader("X-Traceora-RequestId", context.requestId);
          res.setHeader("Cache-Control", "private, no-store");
          res.setHeader(
            "X-Traceora-Events",
            serializeTraceEvents(context.events),
          );
        } catch {
          /* Never interrupt the host response. */
        }
      }
      return Reflect.apply(writeHead, this, args);
    } as typeof writeHead;
    asyncLocalStorage.run(context, next);
  };
}
