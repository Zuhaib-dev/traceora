import { actionRoot, automaticEnabled } from "./interactions";
import { EventEmitter } from "./EventEmitter";

export function setupRouterInstrumentation(emitter: EventEmitter) {
  if (typeof window === "undefined" || !window.history) return;

  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;

  let active = true;
  const automatic = automaticEnabled(emitter);
  // Compare URLs locally so hash and query navigations count, without
  // recording identifiers, query strings, history state or fragment text.
  const locationKey = () =>
    automatic ? window.location.href : window.location.pathname;
  let currentPath = locationKey();
  function emitRouteChange(type: string) {
    const next = locationKey();
    if (!active || currentPath === next) return;
    const previous = currentPath;
    currentPath = next;
    if (automatic) {
      const root = actionRoot(emitter);
      const route = {
        type: "ROUTE_CHANGE" as const,
        source: "HistoryAPI",
        metadata: { navigationType: type },
      };
      if (root)
        emitter.emit({ ...route, traceId: root.traceId, parentId: root.id });
      else emitter.startTrace("Navigate", { automatic: true }).emit(route);
    } else {
      emitter.emit({
        type: "ROUTE_CHANGE",
        source: "HistoryAPI",
        metadata: { from: previous, to: next, navigationType: type },
      });
    }
  }

  const wrappedPushState = function (
    this: History,
    ...args: Parameters<History["pushState"]>
  ) {
    const result = originalPushState.apply(this, args);
    emitRouteChange("push");
    return result;
  };
  history.pushState = wrappedPushState;

  const wrappedReplaceState = function (
    this: History,
    ...args: Parameters<History["replaceState"]>
  ) {
    const result = originalReplaceState.apply(this, args);
    emitRouteChange("replace");
    return result;
  };
  history.replaceState = wrappedReplaceState;

  const onPopState = () => {
    emitRouteChange("popstate");
  };
  const onHashChange = () => emitRouteChange("hashchange");
  window.addEventListener("popstate", onPopState);
  if (automatic) window.addEventListener("hashchange", onHashChange);

  return () => {
    active = false;
    if (history.pushState === wrappedPushState)
      history.pushState = originalPushState;
    if (history.replaceState === wrappedReplaceState)
      history.replaceState = originalReplaceState;
    window.removeEventListener("popstate", onPopState);
    if (automatic) window.removeEventListener("hashchange", onHashChange);
  };
}
