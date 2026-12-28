"use client";
/* Two charts that cover most portal needs: change over time, and comparing amounts. Colours are checked for
   contrast and colour blindness in both themes; keep series in this order and never use more than four. */
import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";

const INK = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];
export interface Series {
  name: string;
  values: number[];
}

/** Round steps for the axis: 1, 2 or 5 times a power of ten. */
function ticks(max: number) {
  const raw = max / 4,
    mag = 10 ** Math.floor(Math.log10(raw || 1)),
    step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

export function LineChart({
  label,
  days,
  series,
  format = (n) => n.toLocaleString("en-GB"),
  height = 240,
}: {
  label: string;
  days: string[];
  series: Series[];
  format?: (n: number) => string;
  height?: number;
}) {
  const [at, setAt] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Drawn at its real width, so the labels are the same size on a phone and on a wide screen.
  const [W, setW] = useState(720);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => {
      if (el.clientWidth) setW(el.clientWidth);
    };
    look();
    const eye = new ResizeObserver(look);
    eye.observe(el);
    return () => eye.disconnect();
  }, []);
  const R = 12,
    T = 12,
    B = 28;
  const ys = ticks(Math.max(1, ...series.flatMap((s) => s.values))),
    top = ys[ys.length - 1];
  const L = 18 + 7 * Math.max(...ys.map((v) => format(v).length));
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, days.length - 1),
    y = (v: number) => T + (1 - v / top) * (height - T - B);
  const every = Math.ceil(
    days.length / Math.max(2, Math.floor((W - L - R) / 92)),
  );
  const move = (e: PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (r)
      setAt(
        Math.max(
          0,
          Math.min(
            days.length - 1,
            Math.round(
              (((e.clientX - r.left) / r.width) * W - L) /
                ((W - L - R) / Math.max(1, days.length - 1)),
            ),
          ),
        ),
      );
  };
  return (
    <figure className="k-chart-wrap">
      {series.length > 1 && (
        <div className="k-legend-row">
          {series.map((s, i) => (
            <span key={s.name}>
              <i style={{ background: INK[i] }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <div
        className="k-chart"
        ref={box}
        onPointerMove={move}
        onPointerLeave={() => setAt(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${height}`}
          role="img"
          aria-label={label}
          tabIndex={0}
          onBlur={() => setAt(null)}
          onKeyDown={(e) => {
            const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
            if (d) {
              e.preventDefault();
              setAt((a) =>
                Math.max(
                  0,
                  Math.min(
                    days.length - 1,
                    (a ?? (d > 0 ? -1 : days.length)) + d,
                  ),
                ),
              );
            }
          }}
        >
          {ys.map((v) => (
            <g key={v}>
              <line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
              <text x={L - 10} y={y(v) + 4} textAnchor="end">
                {format(v)}
              </text>
            </g>
          ))}
          {days.map(
            (d, i) =>
              i % every === 0 && (
                <text
                  key={i}
                  x={x(i)}
                  y={height - 6}
                  textAnchor={
                    i === 0 ? "start" : x(i) > W - 40 ? "end" : "middle"
                  }
                >
                  {d}
                </text>
              ),
          )}
          {at !== null && (
            <line
              x1={x(at)}
              x2={x(at)}
              y1={T}
              y2={height - B}
              stroke="var(--faint)"
              strokeWidth="1"
            />
          )}
          {series.map((s, n) => (
            <path
              key={s.name}
              d={s.values
                .map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`)
                .join("")}
              fill="none"
              stroke={INK[n]}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {at !== null &&
            series.map((s, n) => (
              <circle
                key={s.name}
                cx={x(at)}
                cy={y(s.values[at])}
                r="5"
                fill={INK[n]}
                stroke="var(--surface)"
                strokeWidth="2"
              />
            ))}
        </svg>
        {at !== null && (
          <div
            className="k-tip"
            style={{
              left:
                at > days.length / 2
                  ? "auto"
                  : `calc(${(x(at) / W) * 100}% + 12px)`,
              right:
                at > days.length / 2
                  ? `calc(${100 - (x(at) / W) * 100}% + 12px)`
                  : "auto",
            }}
          >
            {days[at]}
            {series.map((s) => (
              <div key={s.name}>
                <b>{format(s.values[at])}</b> {series.length > 1 && s.name}
              </div>
            ))}
          </div>
        )}
      </div>
      <details className="k-chart-foot">
        <summary>See the numbers</summary>
        <div className="k-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                {series.map((s) => (
                  <th key={s.name} scope="col">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={i}>
                  <th scope="row" style={{ fontWeight: 500 }}>
                    {d}
                  </th>
                  {series.map((s) => (
                    <td key={s.name}>{format(s.values[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Amounts side by side, biggest first unless the order means something. */
export function BarList({
  label,
  items,
  format = (n) => n.toLocaleString("en-GB"),
}: {
  label: string;
  items: { name: string; value: number; note?: string }[];
  format?: (n: number) => string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="k-bars" aria-label={label}>
      {items.map((i) => (
        <li key={i.name}>
          <span>
            {i.name}
            {i.note && <span className="k-soft"> {i.note}</span>}
          </span>
          <b>{format(i.value)}</b>
          <span className="track" aria-hidden>
            <i style={{ width: `${(i.value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
