const eventTypes = [
  "APP_START",
  "COMPONENT_MOUNT",
  "COMPONENT_RENDER",
  "COMPONENT_UNMOUNT",
  "USER_INTERACTION",
  "STATE_CHANGE",
  "NETWORK_REQUEST",
  "NETWORK_RESPONSE",
  "NETWORK_ERROR",
  "PERFORMANCE_WARNING",
  "CONSOLE_WARNING",
  "CONSOLE_ERROR",
  "ROUTE_CHANGE",
  "DATABASE_QUERY",
  "WEB_VITALS",
  "SERVER_ACTION",
  "ERROR",
] as const;
export type TraceEventType = (typeof eventTypes)[number];

export interface TraceEvent {
  id: string;
  type: TraceEventType;
  timestamp: number;
  source?: string;
  duration?: number;
  traceId?: string;
  parentId?: string;
  metadata?: Record<string, unknown>;
}

export function isTraceEvent(value: unknown): value is TraceEvent {
  if (!value || typeof value !== "object") return false;
  const e = value as Partial<TraceEvent>;
  const validId = (id: unknown) =>
    typeof id === "string" && /^[\w.-]{1,128}$/.test(id);
  return (
    validId(e.id) &&
    !!e.type &&
    eventTypes.includes(e.type) &&
    Number.isFinite(e.timestamp) &&
    Math.abs(e.timestamp!) <= 8.64e15 &&
    (e.traceId === undefined || validId(e.traceId)) &&
    (e.parentId === undefined || validId(e.parentId)) &&
    (e.source === undefined || typeof e.source === "string") &&
    (e.duration === undefined ||
      (Number.isFinite(e.duration) && e.duration >= 0)) &&
    (e.metadata === undefined ||
      (!!e.metadata &&
        typeof e.metadata === "object" &&
        !Array.isArray(e.metadata)))
  );
}

const sensitive =
  /authorization|cookie|token|secret|password|credential|api[-_]?key|email|phone|ssn|sessionid/i;

export function sanitizeTraceData(
  value: unknown,
  depth = 0,
  redactKeys: string[] = [],
): unknown {
  // Share a traversal budget across siblings, even for cyclic or deeply nested snapshots.
  let remaining = 1024;
  function visit(item: unknown, level: number): unknown {
    if (--remaining < 0 || level > 7) return "[Truncated]";
    if (typeof item === "string") {
      return item
        .slice(0, 2048)
        .replace(/(https?:\/\/)[^/\s@]+@/gi, "$1")
        .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[REDACTED]")
        .replace(/((?:https?:\/\/|\/)[^\s?#]*)[?#][^\s]*/gi, "$1")
        .replace(
          /(\/(?:tokens?|password|reset|secrets?|sessions?|invite|api[-_]?key)\/)[^/?#\s]+/gi,
          "$1[REDACTED]",
        )
        .replace(/\b(Bearer|Basic)\s+[^\s"'\x60]+/gi, "$1 [REDACTED]")
        .replace(
          /(["']?(?:authorization|cookie|token|secret|password|credential|api[-_]?key|email|phone|ssn|sessionid)["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi,
          "$1[REDACTED]",
        );
    }
    if (Array.isArray(item))
      return item.slice(0, 100).map((v) => visit(v, level + 1));
    if (item && typeof item === "object") {
      const result: Record<string, unknown> = {};
      for (const key of Object.keys(item).slice(0, 100)) {
        if (remaining <= 0) break;
        if (key === "__proto__" || key.length > 256) continue;
        const field = Object.getOwnPropertyDescriptor(item, key);
        if (!field || !("value" in field)) continue;
        result[key] =
          sensitive.test(key) ||
          redactKeys.some((extra) => key.toLowerCase() === extra.toLowerCase())
            ? "[REDACTED]"
            : visit(field.value, level + 1);
      }
      return result;
    }
    if (typeof item === "function" || typeof item === "symbol")
      return "[Omitted]";
    if (typeof item === "bigint") return String(item);
    return item;
  }
  try {
    return visit(value, depth);
  } catch {
    return "[Unavailable]";
  }
}
