import {
  createDiagnosticReport,
  parseDiagnosticReport,
  EventEmitter,
  EventStore,
  TraceEvent,
} from "@traceora/core";

export interface SessionOptions {
  storageKey?: string;
  persistHistory?: boolean;
}

export function readSession(key: string) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSession(key: string, value?: string) {
  try {
    if (value === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

// Keep navigation history small and omit payloads and developer-supplied state by default.
const navigationFields = new Set([
  "url",
  "method",
  "status",
  "ok",
  "durationMs",
  "phase",
  "sizeBytes",
  "server",
  "mocked",
  "issue",
  "navigationType",
  "operation",
  "model",
]);
function summary(event: TraceEvent): TraceEvent {
  const { id, type, source, traceId, parentId, timestamp, duration, metadata } =
    event;
  return {
    id,
    type,
    source,
    traceId,
    parentId,
    timestamp,
    duration,
    metadata: Object.fromEntries(
      Object.entries(metadata ?? {}).filter(
        ([key, value]) =>
          (navigationFields.has(key) ||
            (type === "ROUTE_CHANGE" && (key === "from" || key === "to")) ||
            (type === "WEB_VITALS" &&
              ["name", "value", "rating"].includes(key))) &&
          ["number", "boolean", "string"].includes(typeof value),
      ),
    ),
  };
}

export function createSession(
  enabled: boolean,
  maxEvents: number | undefined,
  options: SessionOptions,
) {
  const key = "traceora:1:" + (options.storageKey || "default");
  const store = new EventStore(maxEvents);
  const emitter = new EventEmitter(store, enabled);
  const history = key + ":history";
  const permitted = options.persistHistory !== false;
  let remember =
    enabled && permitted && readSession(key + ":remember") !== "off";
  if (enabled && remember) {
    const saved = readSession(history);
    if (saved) {
      try {
        for (const event of parseDiagnosticReport(saved).events)
          store.add(summary(event));
      } catch {
        /* A previous or incomplete report must never prevent startup. */
      }
    }
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    if (!enabled || !remember) return;
    const recent = emitter.getAll().slice(-200).map(summary);
    if (!recent.length) return writeSession(history);
    const data = JSON.stringify(createDiagnosticReport(recent));
    if (!writeSession(history, data)) writeSession(history);
  };
  return {
    emitter,
    key,
    permitted,
    get remember() {
      return remember;
    },
    setRemember(value: boolean) {
      remember = permitted && value;
      writeSession(key + ":remember", remember ? "on" : "off");
      if (!remember) writeSession(history);
      else save();
    },
    connect() {
      if (!remember) writeSession(history);
      const stop = emitter.subscribe((event) => {
        if (event.id === "__traceora_clear__") writeSession(history);
        else if (remember && !timer) timer = setTimeout(save, 400);
      });
      window.addEventListener("pagehide", save);
      return () => {
        stop();
        window.removeEventListener("pagehide", save);
        save();
      };
    },
  };
}
export type Session = ReturnType<typeof createSession>;
