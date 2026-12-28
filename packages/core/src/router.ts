import { EventEmitter } from "./EventEmitter";

export function setupRouterInstrumentation(emitter: EventEmitter) {
  if (typeof window === "undefined" || !window.history) return;

  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;

  let active = true;
  let currentPath = window.location.pathname;

  const emitRouteChange = (newPath: string, type: string) => {
    if (active && currentPath !== newPath) {
      emitter.emit({
        type: "ROUTE_CHANGE",
        source: "HistoryAPI",
        metadata: {
          from: currentPath,
          to: newPath,
          navigationType: type,
        },
      });
      currentPath = newPath;
    }
  };

  const wrappedPushState = function (
    this: History,
    ...args: Parameters<History["pushState"]>
  ) {
    const result = originalPushState.apply(this, args);
    const newPath = window.location.pathname;
    emitRouteChange(newPath, "push");
    return result;
  };
  history.pushState = wrappedPushState;

  const wrappedReplaceState = function (
    this: History,
    ...args: Parameters<History["replaceState"]>
  ) {
    const result = originalReplaceState.apply(this, args);
    const newPath = window.location.pathname;
    emitRouteChange(newPath, "replace");
    return result;
  };
  history.replaceState = wrappedReplaceState;

  const onPopState = () => {
    const newPath = window.location.pathname;
    emitRouteChange(newPath, "popstate");
  };
  window.addEventListener("popstate", onPopState);

  return () => {
    active = false;
    if (history.pushState === wrappedPushState)
      history.pushState = originalPushState;
    if (history.replaceState === wrappedReplaceState)
      history.replaceState = originalReplaceState;
    window.removeEventListener("popstate", onPopState);
  };
}
