//! Draggable vertical divider between the two split panes. Reports the main pane's share of the container width.
import type { KeyboardEvent, PointerEvent, RefObject } from "react";

const KEY_STEP = 0.03;

export function SplitDivider({
  containerRef,
  ratio,
  onChange,
}: {
  containerRef: RefObject<HTMLDivElement>;
  ratio: number;
  onChange: (ratio: number) => void;
}) {
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = containerRef.current?.getBoundingClientRect();
    if (box && box.width > 0) onChange((e.clientX - box.left) / box.width);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") onChange(ratio - KEY_STEP);
    else if (e.key === "ArrowRight") onChange(ratio + KEY_STEP);
    else return;
    e.preventDefault();
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-valuenow={Math.round(ratio * 100)}
      tabIndex={0}
      title="Drag to resize the two terminals"
      style={{ order: 1 }}
      className="w-1.5 shrink-0 cursor-col-resize touch-none bg-border hover:bg-accent/50 focus-visible:bg-accent/60 active:bg-accent/60 outline-none transition-colors"
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
    />
  );
}
