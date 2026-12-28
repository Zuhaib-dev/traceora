import { sanitizeTraceData, type TraceEvent } from "./types";

// Live capabilities never travel with a serialized or rehydrated event.
const previews = new WeakMap<TraceEvent, Promise<string | undefined>>();
const requests = new WeakSet<TraceEvent>();
export const markRequest = (event: TraceEvent) => requests.add(event);
export const isLiveRequest = (event: TraceEvent) => requests.has(event);
export const responsePreview = (event: TraceEvent) => previews.get(event);
const limit = 8192;
function eligible(type: string | null, length: string | null) {
  const mime = type?.split(";")[0].trim().toLowerCase();
  if (
    !length ||
    !Number.isSafeInteger(+length) ||
    +length <= 0 ||
    +length > limit
  )
    return;
  if (mime === "text/plain") return "text";
  if (mime === "application/json" || mime?.endsWith("+json")) return "json";
}
function clean(text: string, kind: string) {
  if (text.length > limit || new TextEncoder().encode(text).length > limit)
    return;
  const value =
    kind === "json"
      ? JSON.stringify(sanitizeTraceData(JSON.parse(text)), null, 2)
      : String(sanitizeTraceData(text));
  return value.length > 2048 ? value.slice(0, 2048) + "…" : value;
}
async function read(response: Response, kind: string) {
  const reader = response.clone().body?.getReader();
  if (!reader) return;
  const timer = setTimeout(() => {
    void reader.cancel().catch(() => {});
  }, 1500);
  const bytes = new Uint8Array(limit);
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > limit) return;
      bytes.set(value, size);
      size += value.length;
    }
    if (size !== Number(response.headers.get("content-length"))) return;
    return clean(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)),
      kind,
    );
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => {});
  }
}
export function previewFetch(event: TraceEvent, response: Response) {
  try {
    const kind = eligible(
      response.headers.get("content-type"),
      response.headers.get("content-length"),
    );
    if (
      kind &&
      !response.headers.has("content-encoding") &&
      response.type !== "opaque" &&
      !response.redirected
    )
      previews.set(
        event,
        read(response, kind).catch(() => undefined),
      );
  } catch {
    /* Diagnostics must never affect delivery. */
  }
}
export function previewXHR(event: TraceEvent, xhr: XMLHttpRequest) {
  try {
    const kind = eligible(
      xhr.getResponseHeader("content-type"),
      xhr.getResponseHeader("content-length"),
    );
    if (
      kind &&
      (!xhr.responseType || xhr.responseType === "text") &&
      !xhr.getResponseHeader("content-encoding") &&
      new URL(xhr.responseURL).origin === window.location.origin
    )
      previews.set(event, Promise.resolve(clean(xhr.responseText, kind)));
  } catch {
    /* Unsupported or inaccessible response. */
  }
}
