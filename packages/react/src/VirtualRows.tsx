import React, { useLayoutEffect, useRef, useState } from "react";
import { clamp } from "./workspace";

// Parent is the positioned scroll container. Findings can precede the rows.
export function VirtualRows<T extends { id: string }>({
  items,
  height,
  children,
  active,
  name,
  revealActive = false,
}: {
  items: T[];
  height: number;
  children: (item: T) => React.ReactElement;
  active?: T;
  name: string;
  revealActive?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState({ first: 0, end: 16 });
  const pending = useRef<number>();
  const activeIndex = active ? items.indexOf(active) : -1;
  useLayoutEffect(() => {
    const rows = ref.current!,
      parent = rows.parentElement!;
    function measure() {
      const top = parent.scrollTop - rows.offsetTop;
      const first = clamp(
        Math.floor(top / height) - 4,
        0,
        Math.max(0, items.length - 1),
      );
      const end = clamp(
        Math.ceil((top + parent.clientHeight) / height) + 4,
        0,
        items.length,
      );
      setRange((old) =>
        old.first === first && old.end === end ? old : { first, end },
      );
    }
    const resize = new ResizeObserver(measure);
    resize.observe(parent);
    for (const child of parent.children) resize.observe(child);
    parent.addEventListener("scroll", measure);
    measure();
    return () => {
      parent.removeEventListener("scroll", measure);
      resize.disconnect();
    };
  }, [height, items.length]);
  // A finding can select a step far beyond the first waterfall window.
  useLayoutEffect(() => {
    if (activeIndex < 0 || !revealActive) return;
    const parent = ref.current!.parentElement!;
    const top = activeIndex * height;
    if (parent.clientHeight)
      parent.scrollTop = clamp(
        parent.scrollTop,
        top + height - parent.clientHeight,
        top,
      );
  }, [activeIndex, height, revealActive]);
  useLayoutEffect(() => {
    if (pending.current === undefined) return;
    const target = ref.current?.querySelector<HTMLButtonElement>(
      '[data-index="' + pending.current + '"] button',
    );
    if (target) {
      target.focus({ preventScroll: true });
      pending.current = undefined;
    }
  });
  function navigate(e: React.KeyboardEvent) {
    const rows = ref.current!,
      parent = rows.parentElement!;
    const i = Number(
      (e.target as HTMLElement).closest<HTMLElement>("[data-index]")?.dataset
        .index,
    );
    const step = Math.max(1, Math.floor(parent.clientHeight / height));
    const next = new Map([
      ["ArrowDown", i + 1],
      ["ArrowUp", i - 1],
      ["PageDown", i + step],
      ["PageUp", i - step],
      ["Home", 0],
      ["End", items.length - 1],
    ]).get(e.key);
    if (next === undefined || !Number.isFinite(i)) return;
    e.preventDefault();
    const index = clamp(next, 0, items.length - 1);
    const top = rows.offsetTop + index * height;
    parent.scrollTop = clamp(
      parent.scrollTop,
      top + height - parent.clientHeight,
      top,
    );
    pending.current = index;
    setRange({
      first: Math.max(0, index - step - 4),
      end: Math.min(items.length, index + step + 5),
    });
  }
  const { first, end } = range;
  const tab = activeIndex >= first && activeIndex < end ? activeIndex : first;
  return (
    <div
      className="virtual"
      role="list"
      aria-label={name}
      ref={ref}
      style={{ height: items.length * height, paddingTop: first * height }}
      onKeyDown={navigate}
    >
      {items.slice(first, end).map((item, i) => (
        <div
          role="listitem"
          key={item.id}
          data-index={first + i}
          aria-posinset={first + i + 1}
          aria-setsize={items.length}
          style={{ height }}
        >
          {React.cloneElement(children(item), {
            tabIndex: tab === first + i ? 0 : -1,
          })}
        </div>
      ))}
    </div>
  );
}
