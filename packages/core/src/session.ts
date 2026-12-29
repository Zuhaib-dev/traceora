import type { InsightOptions } from "./insights";
import { browserConnection } from "./browserConnection";
import { projectTraceEvent } from "./privacy";
import { parseDiagnosticReport } from "./diagnostics";
import { EventEmitter } from "./EventEmitter";
import { EventStore } from "./EventStore";
import type { TraceEvent } from "./types";
export interface SessionOptions {
  storageKey?: string;
  persistHistory?: boolean;
  connectedMode?: boolean;
  insights?: InsightOptions;
}

export function readSession(key: string) {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSession(key: string, value?: string) {
  if (typeof window === "undefined") return false;
  try {
    if (value === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function summary(event: TraceEvent) {
  return projectTraceEvent(event, "history");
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
        for (const event of parseDiagnosticReport(saved).events.slice(-200))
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
    const { generation, offset } = emitter.revision;
    const recent = emitter
      .readPage({ generation, offset: Math.max(0, offset - 200) }, 200)
      .events.map(summary);
    if (!recent.length) return writeSession(history);
    const data = JSON.stringify({
      format: "traceora-report",
      version: 1,
      createdAt: new Date().toISOString(),
      eventCount: recent.length,
      events: recent,
    });
    if (!writeSession(history, data)) writeSession(history);
  };
  return {
    emitter,
    insights: options.insights,
    connection:
      enabled && options.connectedMode ? browserConnection(emitter) : undefined,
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
      const stop = emitter.subscribeChanges((event) => {
        if (event.type === "clear") writeSession(history);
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
