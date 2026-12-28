import type { EventCursor, EventEmitter, TraceEvent } from "@traceora/core";

export type Snapshot = { cursor?: EventCursor; events: TraceEvent[] };
export function advance(
  source: Pick<EventEmitter, "readPage" | "dropped">,
  previous: Snapshot,
): Snapshot {
  let page = source.readPage(previous.cursor, 512);
  if (!page.reset && !page.events.length && previous.cursor) return previous;
  const events =
    page.reset || page.missed
      ? []
      : previous.events.slice(
          Math.max(
            0,
            source.dropped -
              (previous.cursor?.offset ?? 0) +
              previous.events.length,
          ),
        );
  events.push(...page.events);
  while (page.hasMore) {
    page = source.readPage(page.next, 512);
    events.push(...page.events);
  }
  return { cursor: page.next, events };
}
export type Point = { x: number; y: number };
export const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));
export const defaults = {
  dock: "float",
  theme: "dark",
  width: 810,
  height: 548,
  side: 720,
  bottom: 460,
  split: 43,
} as const;
export type Preferences = {
  dock: "float" | "left" | "right" | "bottom";
  theme: "dark" | "light" | "system";
  width: number;
  height: number;
  side: number;
  bottom: number;
  split: number;
};
export function preferences(raw: Partial<Preferences>): Preferences {
  const size = (
    key: "width" | "height" | "side" | "bottom" | "split",
    min: number,
    max = 10000,
  ) => (Number.isFinite(raw[key]) ? clamp(raw[key]!, min, max) : defaults[key]);
  return {
    dock:
      raw.dock === "left" || raw.dock === "right" || raw.dock === "bottom"
        ? raw.dock
        : "float",
    theme: raw.theme === "light" || raw.theme === "system" ? raw.theme : "dark",
    width: size("width", 320),
    height: size("height", 280),
    side: size("side", 320),
    bottom: size("bottom", 280),
    split: size("split", 30, 65),
  };
}
export function bounds(
  p: Preferences & { panel?: Point; expanded: boolean },
  screen: { width: number; height: number },
) {
  const w = screen.width - 16,
    h = screen.height - 16;
  const floating = p.dock === "float",
    bottom = p.dock === "bottom";
  const width =
    p.expanded || bottom ? w : Math.min(w, floating ? p.width : p.side);
  const height =
    p.expanded || (!floating && !bottom)
      ? h
      : Math.min(h, bottom ? p.bottom : p.height);
  const x = floating
    ? (p.panel?.x ?? w - width - 2)
    : p.dock === "left"
      ? 8
      : screen.width - width - 8;
  const y = floating
    ? (p.panel?.y ?? h - height - 2)
    : screen.height - height - 8;
  return {
    width,
    height,
    x: clamp(x, 8, w - width + 8),
    y: clamp(y, 8, h - height + 8),
  };
}
