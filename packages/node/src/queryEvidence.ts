import { getTraceoraContext, type TraceoraContext } from "./context";

// Scope shape equality to one HTTP request. Never read filter values or SQL.
const shapes = new WeakMap<TraceoraContext, Map<string, string>>();
export function queryEvidence(
  model: unknown,
  operation: string,
  result: unknown,
  filter: () => unknown,
) {
  const context = getTraceoraContext();
  if (!context || !model || model === "UnknownModel") return {};
  try {
    if (operation === "findMany" || operation === "find")
      return Array.isArray(result)
        ? { listRead: true, rowCount: result.length }
        : {};
    if (
      !["findUnique", "findUniqueOrThrow", "findOne", "findFirst"].includes(
        operation,
      )
    )
      return {};
    const where = filter();
    if (!where || typeof where !== "object" || Array.isArray(where)) return {};
    const keys = Object.keys(where);
    if (!keys.length || keys.length > 12 || keys.some((k) => k.length > 128))
      return {};
    const key = JSON.stringify([model, operation, keys.sort()]);
    let map = shapes.get(context);
    if (!map) {
      map = new Map();
      shapes.set(context, map);
    }
    if (!map.has(key) && map.size < 100)
      map.set(key, "lookup-" + (map.size + 1));
    return { lookupId: map.get(key) };
  } catch {
    return {};
  }
}
