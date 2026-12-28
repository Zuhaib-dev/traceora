import { markRequest, previewFetch, previewXHR } from "./preview";
import {
  actionRoot,
  automaticEnabled,
  markSuppliedTrace,
} from "./interactions";
import { traceIdForRoot } from "./identity";
import { EventEmitter, TraceHandle } from "./EventEmitter";
import { sanitizeTraceData, isTraceEvent } from "./types";

export interface RequestMock {
  status: number;
  body: unknown;
  delayMs?: number;
  offline?: boolean;
}
export function requestMocks() {
  const host = window as Window & {
    __TRACEORA_MOCKS__?: Record<string, RequestMock>;
  };
  return (host.__TRACEORA_MOCKS__ ??= Object.create(null));
}

export interface NetworkInstrumentationConfig {
  allowedTracingOrigins?: (string | RegExp)[];
  captureRequestBodies?: boolean;
  captureResponseBodies?: boolean;
  captureRequestHeaders?: boolean;
  /** Opt in only when the server accepts the extra CORS header. */
  propagateRequestId?: boolean;
}

export function setupNetworkInstrumentation(
  emitter: EventEmitter,
  instrumentationConfig?: NetworkInstrumentationConfig,
) {
  if (typeof window === "undefined" || !window.fetch) {
    return;
  }

  let active = true;
  const originalFetch = window.fetch;
  let originalXhrOpen: typeof XMLHttpRequest.prototype.open | undefined;
  let originalXhrSend: typeof XMLHttpRequest.prototype.send | undefined;
  let originalXhrSetRequestHeader:
    typeof XMLHttpRequest.prototype.setRequestHeader | undefined;
  const isTraceId = (value: string | null): value is string =>
    !!value && /^[A-Za-z0-9_-]{1,128}$/.test(value);
  function allowed(url: string) {
    try {
      const origin = new URL(
        url,
        window.location.href || window.location.origin,
      ).origin;
      return (
        origin === window.location.origin ||
        !!instrumentationConfig?.allowedTracingOrigins?.some((entry) => {
          if (typeof entry === "string") {
            try {
              return origin === new URL(entry).origin;
            } catch {
              return false;
            }
          }
          return new RegExp(entry.source, entry.flags).test(origin);
        })
      );
    } catch {
      return false;
    }
  }

  const requestHeader = "x-traceora-requestid";
  function receive(
    raw: string | null,
    traceId: string,
    parentId: string,
    echoed?: string | null,
  ) {
    if (echoed != null && echoed !== parentId) return;
    if (!raw || raw.length > 8192) return;
    try {
      const incoming: unknown = JSON.parse(raw);
      if (!Array.isArray(incoming)) return;
      for (const event of incoming.slice(0, 100)) {
        if (
          !isTraceEvent(event) ||
          event.traceId !== traceId ||
          emitter.getById(event.id)
        )
          continue;
        emitter.record({
          ...event,
          parentId: event.parentId ?? parentId,
          metadata: { ...event.metadata, server: true },
        });
      }
    } catch {
      /* Ignore malformed telemetry without affecting the response. */
    }
  }

  function start(
    method: string,
    url: string,
    id?: string | null,
  ): TraceHandle & { root?: string; background?: boolean } {
    if (id && isTraceId(id)) {
      markSuppliedTrace(emitter);
      return {
        traceId: id,
        root: emitter.getInteractionId(id),
        emit: (event) => emitter.emit({ ...event, traceId: id }),
      };
    }
    if (automaticEnabled(emitter)) {
      const action = actionRoot(emitter);
      const traceId = action?.traceId ?? traceIdForRoot();
      return {
        traceId,
        root: action?.id,
        background: !action,
        emit: (event) => emitter.emit({ ...event, traceId }),
      };
    }
    const trace = emitter.startTrace(method + " " + url, { url, method });
    return { ...trace, root: emitter.getInteractionId(trace.traceId) };
  }
  const safeUrl = (value: string) => {
    try {
      const parsed = new URL(
        value,
        window.location.href || window.location.origin,
      );
      return /^https?:$/.test(parsed.protocol)
        ? parsed.origin + parsed.pathname
        : parsed.protocol;
    } catch {
      return value.split(/[?#]/, 1)[0];
    }
  };

  // Per-runtime equality tokens convey matching paths without exporting URLs.
  const endpoints = new Map<string, string>();
  let serial = 0;
  function endpointId(url: string, method?: string) {
    if (method?.toUpperCase() !== "GET" || url.includes("?")) return {};
    const path = safeUrl(url);
    if (path.length > 2048 || !/^https?:\/\//.test(path)) return {};
    let id = endpoints.get(path);
    if (!id) {
      if (endpoints.size >= 256)
        endpoints.delete(endpoints.keys().next().value!);
      id = "endpoint-" + ++serial;
      endpoints.set(path, id);
    }
    return { endpointId: id };
  }
  const unsubscribe = emitter.subscribeChanges((change) => {
    if (change.type === "clear") endpoints.clear();
  });
  const previousPolicy = emitter.canPropagate;
  emitter.canPropagate = allowed;
  window.fetch = async function (...args) {
    if (!active || !emitter.enabled) return originalFetch.apply(this, args);
    const [resource, config] = args;

    let url = "";
    if (typeof resource === "string") url = resource;
    else if (resource instanceof Request) url = resource.url;
    else if (resource instanceof URL) url = resource.toString();

    const method =
      config?.method || (resource instanceof Request ? resource.method : "GET");
    const displayUrl = safeUrl(url);

    if (url.startsWith("/__open-in-editor?"))
      return originalFetch.apply(this, args);
    const headers = new Headers(
      config?.headers ??
        (resource instanceof Request ? resource.headers : undefined),
    );
    const supplied = headers.get("X-Traceora-TraceId");
    const trace = start(method, displayUrl, supplied);
    const shouldInject =
      allowed(url) &&
      (config?.mode ??
        (resource instanceof Request ? resource.mode : undefined)) !==
        "no-cors";
    if (shouldInject && !isTraceId(supplied)) {
      headers.set("X-Traceora-TraceId", trace.traceId);
    }
    const newArgs: Parameters<typeof fetch> = shouldInject
      ? [resource, { ...config, headers }]
      : args;

    // Try to parse GraphQL
    let graphqlOperation = undefined;
    let requestBody = undefined;

    try {
      const body = config?.body;
      if (
        instrumentationConfig?.captureRequestBodies &&
        body &&
        typeof body === "string" &&
        body.length <= 8192
      ) {
        requestBody = String(sanitizeTraceData(body));
        const parsed = JSON.parse(body);
        const clean = sanitizeTraceData(parsed);
        if (JSON.stringify(clean) !== JSON.stringify(parsed))
          requestBody = JSON.stringify(clean);
        if (parsed?.query) {
          graphqlOperation = {
            operationName: parsed.operationName || "AnonymousQuery",
            query: parsed.query,
            variables: parsed.variables,
          };
        }
      }
    } catch (e) {
      // Not JSON, ignore
    }

    const generation = emitter.revision.generation;
    const request = trace.emit({
      type: "NETWORK_REQUEST",
      parentId: trace.root,
      source: "window.fetch",
      metadata: {
        url: displayUrl,
        method,
        ...(trace.background ? { background: true } : {}),
        ...endpointId(url, method),
        hasQuery: url.includes("?"),
        graphql: sanitizeTraceData(graphqlOperation),

        ...(instrumentationConfig?.captureRequestHeaders
          ? {
              requestHeaders: sanitizeTraceData(
                Object.fromEntries(headers.entries()),
              ),
            }
          : {}),
        ...(instrumentationConfig?.captureRequestBodies
          ? {
              replayConfig: {
                url: displayUrl,
                method,
                body: requestBody,
                contentType: headers.get("content-type"),
                incomplete:
                  url.includes("?") ||
                  sanitizeTraceData(displayUrl) !== displayUrl ||
                  (resource instanceof Request && !!resource.body) ||
                  (config?.body != null && requestBody !== config.body),
              },
            }
          : {}),
      },
    });

    markRequest(request);
    const propagate = shouldInject && instrumentationConfig?.propagateRequestId;
    if (propagate && !headers.has(requestHeader))
      headers.set(requestHeader, request.id);
    const startTime = performance.now();

    const mock = requestMocks()[method.toUpperCase() + " " + displayUrl];
    try {
      if (mock) {
        const signal =
          config?.signal ??
          (resource instanceof Request ? resource.signal : undefined);
        signal?.throwIfAborted();
        if (mock.delayMs)
          await new Promise<void>((resolve, reject) => {
            const abort = () => {
              clearTimeout(timer);
              reject(signal?.reason);
            };
            const timer = setTimeout(
              () => {
                signal?.removeEventListener("abort", abort);
                resolve();
              },
              Math.min(30000, Math.max(0, mock.delayMs!)),
            );
            signal?.addEventListener("abort", abort, { once: true });
          });
        if (mock.offline) throw new TypeError("Simulated offline");
      }
      const response = mock
        ? new Response(
            [204, 205, 304].includes(mock.status)
              ? null
              : JSON.stringify(mock.body),
            {
              status: mock.status,
              headers: {
                "content-type": "application/json",
                "x-traceora-mocked": "true",
              },
            },
          )
        : await originalFetch.apply(this, newArgs);
      const duration = performance.now() - startTime;
      if (!active || generation !== emitter.revision.generation)
        return response;
      if (shouldInject)
        receive(
          response.headers.get("x-traceora-events"),
          trace.traceId,
          request.id,
          propagate ? response.headers.get(requestHeader) : null,
        );

      const contentLength = response.headers.get("content-length");
      const sizeBytes = contentLength ? parseInt(contentLength, 10) : undefined;

      const result = trace.emit({
        type: "NETWORK_RESPONSE",
        parentId: request.id,
        source: "window.fetch",
        duration,
        metadata: {
          url: displayUrl,
          method,
          status: response.status,
          ...(mock ? { mocked: true } : {}),
          ok: response.ok,
          sizeBytes,
        },
      });

      if (
        instrumentationConfig?.captureResponseBodies &&
        emitter.enabled &&
        displayUrl.startsWith(window.location.origin + "/")
      )
        previewFetch(result, response);
      return response;
    } catch (error) {
      if (!active || generation !== emitter.revision.generation) throw error;
      const duration = performance.now() - startTime;

      trace.emit({
        type: "NETWORK_ERROR",
        parentId: request.id,
        source: "window.fetch",
        duration,
        metadata: {
          url: displayUrl,
          method,
          ...(mock ? { mocked: true, offline: !!mock.offline } : {}),
          ...(error instanceof Error && error.name === "AbortError"
            ? { aborted: true }
            : {}),
          error: error instanceof Error ? error.message : String(error),
        },
      });
      throw error;
    }
  };
  const wrappedFetch = window.fetch;

  if (typeof window.XMLHttpRequest !== "undefined") {
    originalXhrOpen = XMLHttpRequest.prototype.open;
    originalXhrSend = XMLHttpRequest.prototype.send;
    originalXhrSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader;

    const pending = new WeakMap<XMLHttpRequest, () => void>();
    interface TraceoraXMLHttpRequest extends XMLHttpRequest {
      _traceora_method?: string;
      _traceora_url?: string;
      _traceora_startTime?: number;
      _traceora_trace?: TraceHandle;
      _traceora_headers?: Record<string, string>;
    }

    // Wrap the overloaded method while retaining its original implementation.
    XMLHttpRequest.prototype.open = function (
      method: string,
      url: string | URL,
      ...args: any[]
    ) {
      const xhr = this as TraceoraXMLHttpRequest;
      pending.get(xhr)?.();
      xhr._traceora_method = method;
      xhr._traceora_url = url.toString();
      xhr._traceora_startTime = 0;
      xhr._traceora_headers = {};

      xhr._traceora_trace = undefined;

      // @ts-expect-error Preserve the platform overload arguments when delegating.
      return originalXhrOpen!.apply(this, [method, url, ...args]);
    };

    XMLHttpRequest.prototype.setRequestHeader = function (
      header: string,
      value: string,
    ) {
      const xhr = this as TraceoraXMLHttpRequest;
      if (!xhr._traceora_headers) {
        xhr._traceora_headers = {};
      }
      xhr._traceora_headers[header.toLowerCase()] = value;
      return originalXhrSetRequestHeader!.apply(this, [header, value]);
    };

    XMLHttpRequest.prototype.send = function (...args: any[]) {
      const xhr = this as TraceoraXMLHttpRequest;
      if (active && emitter.enabled && xhr._traceora_url) {
        const suppliedTraceId = xhr._traceora_headers?.["x-traceora-traceid"];
        const activeTrace = start(
          xhr._traceora_method || "GET",
          safeUrl(xhr._traceora_url),
          suppliedTraceId,
        );
        xhr._traceora_trace = activeTrace;
        const shouldInject = allowed(xhr._traceora_url);
        if (
          shouldInject &&
          (!xhr._traceora_headers ||
            !xhr._traceora_headers["x-traceora-traceid"])
        ) {
          originalXhrSetRequestHeader!.apply(this, [
            "X-Traceora-TraceId",
            activeTrace.traceId,
          ]);
        }

        xhr._traceora_startTime = performance.now();
        const generation = emitter.revision.generation;
        const request = activeTrace.emit({
          parentId: activeTrace.root,
          type: "NETWORK_REQUEST",
          source: "XMLHttpRequest",
          metadata: {
            url: safeUrl(xhr._traceora_url ?? ""),
            method: xhr._traceora_method,
            ...(activeTrace.background ? { background: true } : {}),
            ...endpointId(xhr._traceora_url, xhr._traceora_method),
            hasQuery: xhr._traceora_url.includes("?"),
          },
        });

        const propagate =
          shouldInject && instrumentationConfig?.propagateRequestId;
        if (propagate && xhr._traceora_headers?.[requestHeader] === undefined)
          originalXhrSetRequestHeader!.call(xhr, requestHeader, request.id);

        const handleLoad = () => {
          const startTime = xhr._traceora_startTime;
          if (startTime == null || !xhr._traceora_trace) return;
          const duration = performance.now() - startTime;

          let sizeBytes: number | undefined = undefined;
          const contentLength = xhr.getResponseHeader("content-length");
          if (contentLength) {
            sizeBytes = parseInt(contentLength, 10);
          } else {
            try {
              sizeBytes = xhr.responseText?.length;
            } catch {
              /* responseType is not text */
            }
          }

          if (shouldInject)
            receive(
              xhr.getResponseHeader("x-traceora-events"),
              activeTrace.traceId,
              request.id,
              propagate ? xhr.getResponseHeader(requestHeader) : null,
            );
          const result = xhr._traceora_trace.emit({
            parentId: request.id,
            type: "NETWORK_RESPONSE",
            source: "XMLHttpRequest",
            duration,
            metadata: {
              url: safeUrl(xhr._traceora_url ?? ""),
              method: xhr._traceora_method,
              status: xhr.status,
              ok: xhr.status >= 200 && xhr.status < 300,
              sizeBytes,
            },
          });
          if (instrumentationConfig?.captureResponseBodies && emitter.enabled)
            previewXHR(result, xhr);
        };

        const handleError = (aborted: boolean) => {
          const startTime = xhr._traceora_startTime;
          if (startTime == null || !xhr._traceora_trace) return;
          const duration = performance.now() - startTime;
          xhr._traceora_trace.emit({
            parentId: request.id,
            type: "NETWORK_ERROR",
            source: "XMLHttpRequest",
            duration,
            metadata: {
              url: safeUrl(xhr._traceora_url ?? ""),
              method: xhr._traceora_method,
              ...(aborted ? { aborted: true } : {}),
              error: "Network Error",
            },
          });
        };

        // A browser can run a promise continuation from onload before the next
        // load listener. Read the completed response while it still belongs to this request.
        const types = ["readystatechange", "load", "error", "abort", "timeout"];
        const detach = () => {
          for (const type of types) xhr.removeEventListener(type, finish, true);
          pending.delete(xhr);
        };
        const finish = (event: Event) => {
          if (
            event.type === "readystatechange" &&
            (xhr.readyState !== 4 || !xhr.status)
          )
            return;
          detach();
          if (!active || generation !== emitter.revision.generation) return;
          if (event.type === "load" || event.type === "readystatechange")
            handleLoad();
          else handleError(event.type === "abort");
        };
        pending.set(xhr, detach);
        for (const type of types) xhr.addEventListener(type, finish, true);
      }

      // @ts-expect-error Preserve the platform overload arguments when delegating.
      return originalXhrSend!.apply(this, args);
    };
  }

  (wrappedFetch as any).__traceoraOriginal = originalFetch;
  const wrappedXhrOpen =
    typeof window.XMLHttpRequest !== "undefined"
      ? XMLHttpRequest.prototype.open
      : undefined;
  const wrappedXhrSend =
    typeof window.XMLHttpRequest !== "undefined"
      ? XMLHttpRequest.prototype.send
      : undefined;
  const wrappedXhrSetRequestHeader =
    typeof window.XMLHttpRequest !== "undefined"
      ? XMLHttpRequest.prototype.setRequestHeader
      : undefined;

  return () => {
    active = false;
    unsubscribe();
    endpoints.clear();
    if (emitter.canPropagate === allowed) emitter.canPropagate = previousPolicy;
    if (window.fetch === wrappedFetch) {
      window.fetch = originalFetch;
    }
    if (typeof window.XMLHttpRequest !== "undefined") {
      if (originalXhrOpen && XMLHttpRequest.prototype.open === wrappedXhrOpen)
        XMLHttpRequest.prototype.open = originalXhrOpen;
      if (originalXhrSend && XMLHttpRequest.prototype.send === wrappedXhrSend)
        XMLHttpRequest.prototype.send = originalXhrSend;
      if (
        originalXhrSetRequestHeader &&
        XMLHttpRequest.prototype.setRequestHeader === wrappedXhrSetRequestHeader
      ) {
        XMLHttpRequest.prototype.setRequestHeader = originalXhrSetRequestHeader;
      }
    }
  };
}
