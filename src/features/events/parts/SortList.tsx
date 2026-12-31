import {
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { GripVertical } from "lucide-react";

interface Drag {
  from: number;
  to: number;
  dy: number;
  /** The row being moved, plus the gap under it. */
  step: number;
}

/** A list you reorder by its handles: drag, or focus a handle and press the arrow keys. */
export function SortList<T>({
  label,
  items,
  keyOf,
  nameOf,
  onOrder,
  still,
  children,
}: {
  label: string;
  items: T[];
  keyOf: (item: T) => string;
  nameOf: (item: T) => string;
  onOrder: (items: T[]) => void;
  /** For someone who can look and not change it. */
  still?: boolean;
  children: (item: T, i: number) => ReactNode;
}) {
  const list = useRef<HTMLUListElement>(null);
  const start = useRef<{ y: number; mids: number[] } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [said, setSaid] = useState("");

  const place = (from: number, to: number) => {
    if (from === to || to < 0 || to >= items.length) return;
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    onOrder(next);
    setSaid(`${nameOf(items[from])} is now ${to + 1} of ${items.length}`);
  };
  const down = (e: PointerEvent<HTMLButtonElement>, i: number) => {
    const rows = [...(list.current?.children ?? [])].map((el) =>
      el.getBoundingClientRect(),
    );
    if (!rows[i]) return;
    e.preventDefault();
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = {
      y: e.clientY,
      mids: rows.map((r) => r.top + r.height / 2),
    };
    const gap = rows.length > 1 ? rows[1].top - rows[0].bottom : 0;
    setDrag({ from: i, to: i, dy: 0, step: rows[i].height + gap });
  };
  const move = (e: PointerEvent) => {
    const s = start.current;
    if (!s || !drag) return;
    const dy = e.clientY - s.y;
    const at = s.mids[drag.from] + dy;
    let to = drag.from;
    s.mids.forEach((m, i) => {
      if (i > drag.from && at > m) to = Math.max(to, i);
      if (i < drag.from && at < m) to = Math.min(to, i);
    });
    setDrag({ ...drag, dy, to });
  };
  const up = () => {
    if (start.current && drag) place(drag.from, drag.to);
    start.current = null;
    setDrag(null);
  };
  const keys = (e: KeyboardEvent, i: number) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    place(i, i + by);
  };
  const shift = (i: number) => {
    if (!drag) return undefined;
    if (i === drag.from) return `translateY(${drag.dy}px)`;
    if (i > drag.from && i <= drag.to) return `translateY(${-drag.step}px)`;
    if (i < drag.from && i >= drag.to) return `translateY(${drag.step}px)`;
    return undefined;
  };

  return (
    <>
      <ul
        ref={list}
        className="ev-sort"
        aria-label={label}
        data-moving={drag ? "" : undefined}
      >
        {items.map((item, i) => (
          <li
            key={keyOf(item)}
            data-held={drag?.from === i ? "" : undefined}
            style={{ transform: shift(i) }}
          >
            {!still && (
              <button
                type="button"
                className="grip"
                aria-label={`Move ${nameOf(item)}. Press the up or down arrow.`}
                onPointerDown={(e) => down(e, i)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
                onKeyDown={(e) => keys(e, i)}
              >
                <GripVertical aria-hidden />
              </button>
            )}
            {children(item, i)}
          </li>
        ))}
      </ul>
      <span className="sr-only" aria-live="polite">
        {said}
      </span>
    </>
  );
}
