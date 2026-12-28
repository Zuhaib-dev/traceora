import { TraceEvent } from "@traceora/core";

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
  if (e.type === "ROUTE_CHANGE")
    return String(m.to ?? m.navigationType ?? "Navigation");
  if (e.type === "WEB_VITALS") return String(m.name) + " " + String(m.value);
  if (e.type === "PERFORMANCE_WARNING") return String(m.issue);
  if (e.type.includes("ERROR") || e.type === "CONSOLE_WARNING")
    return String(m.message ?? m.reason ?? m.error ?? e.source ?? "Error");
  return e.source ?? e.type.replaceAll("_", " ");
}
export function category(e: TraceEvent) {
  if (failed(e)) return "Errors";
  if (e.type.startsWith("COMPONENT")) return "React";
  if (e.type.startsWith("NETWORK")) return "Network";
  if (e.type === "STATE_CHANGE") return "State";
  if (["WEB_VITALS", "PERFORMANCE_WARNING", "CONSOLE_WARNING"].includes(e.type))
    return "Perf";
  return "All";
}

export function timeline(events: TraceEvent[]) {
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
    const parent = items.find(
      (e) => e.id === error?.parentId && e.type === "NETWORK_REQUEST",
    );
    const request =
      parent ??
      items.find(
        (e) => e.type === "NETWORK_REQUEST" && e.id === response?.parentId,
      ) ??
      items.find((e) => e.type === "NETWORK_REQUEST");
    const root = items.find((e) => e.type === "USER_INTERACTION") ?? items[0];
    const main = error ?? request ?? root;
    const title = request && root.metadata?.url ? label(request) : label(root);
    const kind = category(main);
    const matchingResponse = parent
      ? items.find(
          (e) => e.type === "NETWORK_RESPONSE" && e.parentId === parent.id,
        )
      : response;
    const status = Number(matchingResponse?.metadata?.status) || undefined;
    const categories = new Set(items.map(category));
    if (request) categories.add("Network");
    if (
      items.some(
        (e) =>
          e.type === "COMPONENT_RENDER" ||
          (e.type === "DATABASE_QUERY" && duration(e) >= 500) ||
          (e.type === "NETWORK_RESPONSE" && duration(e) >= 1000),
      )
    )
      categories.add("Perf");
    const search = items
      .map((e) =>
        [
          label(e),
          e.type,
          e.source,
          e.traceId,
          e.metadata?.status,
          e.metadata?.url,
          e.metadata?.method,
          e.metadata?.operation,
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
