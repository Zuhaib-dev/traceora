import { eventId, traceIdForRoot } from "./identity";
import type { EventEmitter } from "./EventEmitter";

type Label = "Click button" | "Click link" | "Submit form" | "Navigate";
type Root = { traceId: string; id: string };
type Action = {
  label: Label;
  generation: number;
  root?: Root;
  waitsForSubmit?: boolean;
  supplied?: boolean;
};
type Context = { current: () => Action | undefined };
const contexts = new WeakMap<EventEmitter, Context>();

export function automaticEnabled(emitter: EventEmitter) {
  return contexts.has(emitter);
}

// Consult the browser's currently executing listener on every read. A queued
// callback, a nested unrelated dispatch or a stopped event must never inherit
// the previous action. Browsers without current-event support fail closed.
function current(emitter: EventEmitter) {
  const action = contexts.get(emitter)?.current();
  if (action?.generation === emitter.revision.generation) return action;
}

export function markSuppliedTrace(emitter: EventEmitter) {
  const action = current(emitter);
  if (action) action.supplied = true;
}

export function claimExplicit(emitter: EventEmitter, root: Root) {
  const action = current(emitter);
  if (action) action.root = root;
}

function materialize(emitter: EventEmitter, action: Action): Root {
  if (!action.root) {
    const root = { id: eventId(), traceId: traceIdForRoot() };
    action.root = root;
    emitter.record({
      ...root,
      type: "USER_INTERACTION",
      timestamp: Date.now(),
      source: action.label,
      metadata: { automatic: true },
    });
  }
  return action.root;
}

export function actionRoot(emitter: EventEmitter) {
  const action = current(emitter);
  if (action) return materialize(emitter, action);
}

function classify(event: Event) {
  if (event.type === "popstate" || event.type === "hashchange")
    return { label: "Navigate" as const };
  const path = event
    .composedPath()
    .filter((node): node is Element => node instanceof Element);
  if (
    path.some((node) =>
      node.matches(
        "[data-traceora],[data-traceora-ignore],[contenteditable]:not([contenteditable=false])",
      ),
    )
  )
    return;
  if (event.type === "submit") {
    if (!path[0]?.matches("form")) return;
    const submitter = (event as SubmitEvent).submitter;
    if (submitter?.closest("[data-traceora-ignore]")) return;
    return { label: "Submit form" as const, submitter };
  }
  const target = path.find((node) =>
    node.matches(
      "button,a[href],input,[role=button],[role=link],textarea,select",
    ),
  );
  if (
    !target ||
    target.matches(
      ":disabled,[aria-disabled=true],textarea,select,input:not([type=submit],[type=button],[type=reset],[type=image])",
    )
  )
    return;
  if (target.matches("a[href],[role=link]"))
    return { label: "Click link" as const };
  const submitter =
    target.matches("button,input") &&
    (target as HTMLButtonElement).form &&
    ["submit", "image"].includes((target as HTMLButtonElement).type)
      ? target
      : undefined;
  return { label: "Click button" as const, submitter };
}

export function observeActions(emitter: EventEmitter) {
  const actions = new WeakMap<Event, Action>();
  // Chromium can retain window.event through a microtask checkpoint. Once
  // work is observed, close this dispatch before its queued continuations.
  const observed = new WeakSet<Event>();
  const submissions = new WeakMap<Element, Action>();
  const pending = new Map<Action, ReturnType<typeof setTimeout>>();
  const context: Context = {
    current() {
      const event = window.event;
      if (!event?.eventPhase) return;
      const action = actions.get(event);
      if (action && !observed.has(event)) {
        observed.add(event);
        queueMicrotask(() => actions.delete(event));
      }
      return action;
    },
  };
  contexts.set(emitter, context);
  function finish(action: Action) {
    clearTimeout(pending.get(action));
    pending.delete(action);
    if (
      action.generation === emitter.revision.generation &&
      !action.root &&
      !action.supplied &&
      action.label !== "Navigate"
    )
      materialize(emitter, action);
  }
  function capture(event: Event) {
    if (!event.isTrusted || typeof Element === "undefined") return;
    const info = classify(event);
    if (!info) return;
    const { label, submitter } = info;
    const generation = emitter.revision.generation;
    const prior =
      submitter && event.type === "submit"
        ? submissions.get(submitter)
        : undefined;
    const action: Action =
      prior && pending.has(prior) && prior.generation === generation
        ? prior
        : { label, generation };
    actions.set(event, action);
    if (event.type === "submit") action.label = "Submit form";
    if (submitter && event.type === "click") {
      submissions.set(submitter, action);
      action.waitsForSubmit = true;
    }
    if (submitter && event.type === "submit") submissions.delete(submitter);
    // A submit button's default action follows click bubbling. Keep only its
    // deduplication token until then. Timers never provide trace context.
    if (!pending.has(action))
      pending.set(
        action,
        setTimeout(() => finish(action), 0),
      );
  }
  function bubble(event: Event) {
    const action = actions.get(event);
    if (
      action &&
      (event.type !== "click" ||
        !action.waitsForSubmit ||
        event.defaultPrevented)
    )
      finish(action);
  }
  const types = ["click", "submit", "popstate", "hashchange"];
  for (const type of types) {
    window.addEventListener(type, capture, true);
    window.addEventListener(type, bubble);
  }
  return () => {
    contexts.delete(emitter);
    for (const type of types) {
      window.removeEventListener(type, capture, true);
      window.removeEventListener(type, bubble);
    }
    for (const timer of pending.values()) clearTimeout(timer);
    pending.clear();
  };
}
