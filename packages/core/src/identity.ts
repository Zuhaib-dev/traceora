// randomUUID may be unavailable on a development LAN origin.
export function eventId() {
  if (typeof globalThis.crypto?.randomUUID === "function")
    return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export function traceIdForRoot() {
  return `trace_${eventId().replace(/-/g, "").slice(0, 12)}`;
}
