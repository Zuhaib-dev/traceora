import { EventEmitter } from "./EventEmitter";
import ErrorStackParser from "error-stack-parser";

export function parseErrorFrames(error: Error) {
  try {
    return ErrorStackParser.parse(error).map(
      ({ fileName, lineNumber, columnNumber, functionName }) => ({
        fileName: fileName?.split(/[?#]/)[0],
        lineNumber,
        columnNumber,
        functionName,
      }),
    );
  } catch {
    return [];
  }
}

export function setupErrorInstrumentation(emitter: EventEmitter) {
  if (typeof window === "undefined") return;

  // Catch unhandled runtime errors
  const onError = (event: ErrorEvent) => {
    const error = event.error;
    const frames = error instanceof Error ? parseErrorFrames(error) : [];
    emitter.emit({
      type: "ERROR",
      source: "window.onerror",
      metadata: {
        message: event.message,
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
        stack: event.error?.stack,
        frames,
      },
    });
  };

  // Catch unhandled promise rejections
  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    const error = event.reason;
    const frames = error instanceof Error ? parseErrorFrames(error) : [];
    emitter.emit({
      type: "ERROR",
      source: "window.unhandledrejection",
      metadata: {
        reason:
          event.reason instanceof Error
            ? event.reason.message
            : String(event.reason),
        stack: event.reason instanceof Error ? event.reason.stack : undefined,
        frames,
      },
    });
  };

  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onUnhandledRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onUnhandledRejection);
  };
}
