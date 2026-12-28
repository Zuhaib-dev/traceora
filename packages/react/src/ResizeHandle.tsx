import React, { useRef } from "react";
import { clamp } from "./workspace";

export function ResizeHandle({
  label,
  axis,
  value,
  min,
  max,
  direction = 1,
  change,
  percent = false,
}: {
  label: string;
  axis: "x" | "y";
  value: number;
  min: number;
  max: number;
  direction?: number;
  change: (n: number) => void;
  percent?: boolean;
}) {
  const start = useRef({ value, pos: 0 });
  const position = (event: React.PointerEvent) =>
    axis === "x" ? event.clientX : event.clientY;
  const update = (n: number) => change(clamp(Math.round(n), min, max));
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      title={label}
      aria-orientation={axis === "x" ? "vertical" : "horizontal"}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={value + (percent ? "%" : " px")}
      className={percent ? "divider" : "edge"}
      data-axis={axis}
      data-side={direction === 1 ? "end" : "start"}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { pos: position(e), value };
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const scale = percent
          ? 100 / e.currentTarget.parentElement!.clientWidth
          : 1;
        update(
          start.current.value +
            direction * (position(e) - start.current.pos) * scale,
        );
      }}
      onKeyDown={(e) => {
        const [dec, inc] =
          axis === "x" ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
        if (e.key === "Home") update(min);
        else if (e.key === "End") update(max);
        else if (e.key === dec || e.key === inc)
          update(
            value + (e.key === dec ? -1 : 1) * direction * (percent ? 2 : 16),
          );
        else return;
        e.preventDefault();
      }}
    />
  );
}
