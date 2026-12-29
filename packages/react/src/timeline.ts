import { failedRequest, TraceEvent } from "@traceora/core";

export const filters = [
  "All",
  "Network",
  "Errors",
  "React",
  "State",
  "Perf",
] as const;
export type Filter = (typeof filters)[number];
export const duration = (event: TraceEvent) =>
  Number(event.duration ?? event.metadata?.durationMs ?? 0) || 0;
export const time = (ms: number) =>
  ms >= 1000 ? (ms / 1000).toFixed(2) + " s" : +ms.toFixed(2) + " ms";
export function failed(e: TraceEvent) {
  if (e.type.startsWith("NETWORK_")) return failedRequest(e);
  return (
    e.type.includes("ERROR") ||
    e.metadata?.ok === false ||
    e.metadata?.status === "error" ||
    Number(e.metadata?.status) >= 400
  );
}
export function label(e: TraceEvent) {
  const m = e.metadata ?? {};
  if (e.type.startsWith("NETWORK") && typeof m.url === "string")
    return (
      String(m.method ?? "GET") + " " + m.url.replace(/^https?:\/\/[^/]+/, "")
    );
  if (e.type === "STATE_CHANGE" && m.adapter)
    return [m.cacheKind ?? e.source ?? m.adapter, m.cacheId, m.stage]
      .filter(Boolean)
      .join(" · ");
  if (e.type === "ROUTE_CHANGE")
    return String(m.to ?? m.navigationType ?? "Navigation");
  if (e.type === "WEB_VITALS") return String(m.name) + " " + String(m.value);
  if (e.type === "PERFORMANCE_WARNING") return String(m.issue);
  if (e.type.includes("ERROR") || e.type === "CONSOLE_WARNING")
    return String(m.message ?? m.reason ?? m.error ?? e.source ?? "Error");
  return e.source ?? e.type.replaceAll("_", " ");
}
export function category(e: TraceEvent): Filter {
  if (failed(e)) return "Errors";
  if (e.type.startsWith("COMPONENT")) return "React";
  if (e.type.startsWith("NETWORK")) return "Network";
  if (e.type === "STATE_CHANGE") return "State";
  if (["WEB_VITALS", "PERFORMANCE_WARNING", "CONSOLE_WARNING"].includes(e.type))
    return "Perf";
  return "All";
}

export function paired(request: TraceEvent, response: TraceEvent) {
  return (
    request.type === "NETWORK_REQUEST" &&
    response.parentId === request.id &&
    request.traceId === response.traceId &&
    Boolean(request.metadata?.server) === Boolean(response.metadata?.server)
  );
}

export function timeline(
  events: TraceEvent[],
  evidence: ReadonlySet<string> = new Set(),
) {
  const groups = new Map<string, TraceEvent[]>();
  for (const event of events) {
    const key = event.traceId ? "trace:" + event.traceId : event.id;
    let group = groups.get(key);
    if (!group) {
      group = [];
      groups.set(key, group);
    }
    group.push(event);
  }
  return Array.from(groups, ([id, items]) => {
    const last = items[items.length - 1];
    const error = items.find(failed);
    const response =
      items.find((e) => e.type === "NETWORK_RESPONSE" && failed(e)) ??
      items.find((e) => e.type === "NETWORK_RESPONSE");
    const terminal = error?.type === "NETWORK_ERROR" ? error : response;
    const parent =
      error && !error.type.startsWith("NETWORK_")
        ? items.find(
            (e) => e.type === "NETWORK_REQUEST" && e.id === error.parentId,
          )
        : undefined;
    // A missing parent can be evicted, from another runtime, or ambiguous.
    // Keep the outcome visible without attributing it to a surviving sibling.
    const request =
      parent ??
      (terminal
        ? items.find((e) => paired(e, terminal))
        : items.find((e) => e.type === "NETWORK_REQUEST"));
    const root = items.find((e) => e.type === "USER_INTERACTION") ?? items[0];
    const main = error ?? request ?? root;
    const title =
      root.metadata?.url && terminal && !request
        ? label(terminal)
        : request && root.metadata?.url
          ? label(request)
          : label(root);
    const kind = category(main);
    const matchingResponse = parent
      ? items.find((e) => e.type === "NETWORK_RESPONSE" && paired(parent, e))
      : terminal;
    const status = Number(matchingResponse?.metadata?.status) || undefined;
    const categories = new Set(items.map(category));
    if (request) categories.add("Network");
    if (items.some((e) => e.type === "STATE_CHANGE")) categories.add("State");
    if (items.some((e) => evidence.has(e.id))) categories.add("Perf");
    const search = items
      .map((e) =>
        [
          label(e),
          e.id,
          e.type,
          e.source,
          e.traceId,
          e.metadata?.status,
          e.metadata?.url,
          e.metadata?.method,
          e.metadata?.operation,
          e.metadata?.adapter,
          e.metadata?.cacheKind,
          e.metadata?.stage,
          e.metadata?.cacheId,
        ].join(" "),
      )
      .join(" ")
      .toLowerCase();
    return {
      id,
      items,
      root,
      title,
      kind,
      main,
      request,
      status,
      categories,
      search,
      stamp: last.timestamp,
      elapsed:
        items.length > 1
          ? Math.max(
              duration(matchingResponse ?? main),
              last.timestamp - root.timestamp,
            )
          : duration(main),
    };
  })
    .sort((a, b) => a.stamp - b.stamp)
    .reverse();
}
export type Group = ReturnType<typeof timeline>[number];

// Keep unqualified phrases intact. HTTP predicates must match one exchange.
export function searchGroups(term: string) {
  const fields = new Map<string, string>();
  const phrase = term
    .toLowerCase()
    .replace(
      /(?:^|\s)(id|trace|type|status|method):(\S+)/g,
      (_, key, value) => {
        fields.set(key, value);
        return "";
      },
    )
    .trim();
  const status = fields.get("status");
  const method = fields.get("method");
  return (g: Group) => {
    if (!g.search.includes(phrase)) return false;
    if (
      fields.has("trace") &&
      !g.root.traceId?.toLowerCase().includes(fields.get("trace")!)
    )
      return false;
    if (
      fields.has("id") &&
      !g.items.some((e) => e.id.toLowerCase() === fields.get("id"))
    )
      return false;
    if (
      fields.has("type") &&
      !g.items.some((e) => e.type.toLowerCase() === fields.get("type"))
    )
      return false;
    if (!method && !status) return true;
    return g.items.some((e) => {
      if (
        e.type !== "NETWORK_RESPONSE" &&
        (status || e.type !== "NETWORK_REQUEST")
      )
        return false;
      const code = String(e.metadata?.status ?? "");
      if (
        status &&
        !(
          status === code ||
          (/^[1-5]xx$/.test(status) &&
            code.length === 3 &&
            code[0] === status[0])
        )
      )
        return false;
      if (!method) return true;
      const verb =
        e.metadata?.method ??
        g.items.find((r) => paired(r, e))?.metadata?.method;
      return String(verb ?? "").toLowerCase() === method;
    });
  };
}

export function markdownReport(events: TraceEvent[]) {
  const groups = timeline(events);
  const lines = [
    "# Traceora diagnostic report",
    "",
    events.length + " events in " + groups.length + " groups",
    "",
    "| Group | Events | Duration | HTTP | Failed |",
    "| --- | ---: | ---: | --- | --- |",
  ];
  for (const [i, g] of groups.entries()) {
    lines.push(
      "| " +
        (i + 1) +
        " · " +
        g.root.type +
        " | " +
        g.items.length +
        " | " +
        time(g.elapsed) +
        " | " +
        (g.status ?? "—") +
        " | " +
        (g.items.some(failed) ? "Yes" : "No") +
        " |",
    );
  }
  return lines.join("\n");
}

export function inView(e: TraceEvent, view: string) {
  if (view === "cache")
    return e.type === "STATE_CHANGE" && e.metadata?.adapter === "tanstack";
  if (view === "stores")
    return e.type === "STATE_CHANGE" && e.metadata?.adapter !== "tanstack";
  return e.type.startsWith(view);
}
