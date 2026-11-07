import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

type Props<T> = {
  items: readonly T[];
  getKey: (item: T, index: number) => string;
  onMove: (from: number, to: number) => void;
  disabled?: boolean;
  renderItem: (item: T, index: number, handleProps: ButtonHTMLAttributes<HTMLButtonElement>) => ReactNode;
};

/** Pointer dragging (mouse, pen and touch) and keyboard sorting share one commit. */
export function SortableList<T>({ items, getKey, onMove, disabled, renderItem }: Props<T>) {
  const root = useRef<HTMLDivElement>(null);
  const pointerY = useRef(0);
  const gesture = useRef<{ from: number; to: number; y: number; moved: boolean } | null>(null);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const focusIndex = useRef<number | null>(null);
  useEffect(() => {
    if (focusIndex.current === null) return;
    root.current?.querySelectorAll<HTMLElement>(':scope > [data-sort-row]')[focusIndex.current]?.querySelector<HTMLButtonElement>('[data-sort-handle]')?.focus({ preventScroll: true });
    focusIndex.current = null;
  }, [items]);
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    let frame: number;
    const tick = () => {
      const current = gesture.current;
      const scroller = root.current?.closest('[data-scroll-viewport]');
      if (!current || !scroller) return;
      const bounds = scroller.getBoundingClientRect();
      const delta = pointerY.current < bounds.top + 32 && pointerY.current < current.y ? -10 : pointerY.current > bounds.bottom - 32 && pointerY.current > current.y ? 10 : 0;
      if (delta) {
        scroller.scrollBy(0, delta);
        let distance = Infinity;
        root.current?.querySelectorAll<HTMLElement>(':scope > [data-sort-row]').forEach((row, index) => {
          const box = row.getBoundingClientRect();
          const next = Math.abs(pointerY.current - box.top - box.height / 2);
          if (next < distance) { distance = next; current.to = index; }
        });
        setDrag(previous => previous?.to === current.to ? previous : { from: current.from, to: current.to });
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [dragging]);
  function commit(from: number, to: number) {
    if (from === to) return;
    focusIndex.current = to;
    onMove(from, to);
    setAnnouncement(`Moved item ${from + 1} to position ${to + 1} of ${items.length}.`);
  }
  return <div className="grid min-w-0 gap-1" ref={root}>
    <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
    {/* Handlers read refs only when pointer/keyboard events fire; renderItem receives them as props. */}
    {/* eslint-disable-next-line react-hooks/refs -- The render prop forwards event handlers; it does not execute them. */}
    {items.map((item, index) => <div key={getKey(item, index)} data-sort-row="" className={`min-w-0 rounded-cms ${drag?.from === index ? "opacity-50" : ""} ${drag && drag.to === index && drag.from !== index ? "ring-1 ring-cms-accent" : ""}`}>
      {renderItem(item, index, {
        'aria-label': `Drag item ${index + 1} to reorder`,
        'aria-description': 'Drag to a new position. Use Arrow Up or Arrow Down, Home or End to reorder with the keyboard.',
        ...{ 'data-sort-handle': '' },
        disabled,
        style: { touchAction: 'none', cursor: disabled ? undefined : 'grab' },
        onKeyDown(event) {
          const to = event.key === 'ArrowUp' ? Math.max(0, index - 1) : event.key === 'ArrowDown' ? Math.min(items.length - 1, index + 1) : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : null;
          if (disabled || to === null) return;
          event.preventDefault();
          commit(index, to);
        },
        onPointerDown(event) {
          if (disabled || event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          gesture.current = { from: index, to: index, y: event.clientY, moved: false };
        },
        onPointerMove(event) {
          const current = gesture.current;
          if (!current) return;
          if (Math.abs(event.clientY - current.y) < 4 && !current.moved) return;
          current.moved = true;
          pointerY.current = event.clientY;
          const rows = [...(root.current?.querySelectorAll<HTMLElement>(':scope > [data-sort-row]') ?? [])];
          let distance = Infinity;
          rows.forEach((row, rowIndex) => {
            const box = row.getBoundingClientRect();
            const nextDistance = Math.abs(event.clientY - (box.top + box.height / 2));
            if (nextDistance < distance) { distance = nextDistance; current.to = rowIndex; }
          });
          setDrag({ from: current.from, to: current.to });
        },
        onPointerUp(event) {
          const current = gesture.current;
          gesture.current = null;
          setDrag(null);
          if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
          if (current?.moved) commit(current.from, current.to);
        },
        onPointerCancel() { gesture.current = null; setDrag(null); }
      })}
    </div>)}
  </div>;
}
