"use client";
/* Two charts that cover most portal needs: change over time, and comparing amounts. Colours are checked for
   contrast and colour blindness in both themes; keep series in this order and never use more than four. */
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";

const INK = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];
export interface Series {
  name: string;
  values: number[];
  /** Only when the colour means something, such as a brand. Otherwise the order above decides. */
  color?: string;
}

/** A soft line through every point that never goes above or below the numbers on either side. */
function curve(points: [number, number][]) {
  const n = points.length;
  if (n < 3)
    return points.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join("");
  const step = points
      .slice(1)
      .map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0])),
    lean = points.map((_, i) =>
      i === 0
        ? step[0]
        : i === n - 1
          ? step[n - 2]
          : step[i - 1] * step[i] <= 0
            ? 0
            : (2 * step[i - 1] * step[i]) / (step[i - 1] + step[i]),
    );
  return points
    .map(([x, y], i) => {
      if (!i) return `M${x} ${y}`;
      const [px, py] = points[i - 1],
        w = (x - px) / 3;
      return `C${px + w} ${py + lean[i - 1] * w} ${x - w} ${y - lean[i] * w} ${x} ${y}`;
    })
    .join("");
}

/** Round steps for the axis: 1, 2 or 5 times a power of ten. Counts only get whole numbers. */
function ticks(max: number, whole: boolean) {
  const raw = Math.max(max / 4, whole ? 1 : 0),
    mag = 10 ** Math.floor(Math.log10(raw || 1)),
    step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

export function LineChart({
  label,
  days,
  series,
  format = (n) => n.toLocaleString("en-GB"),
  height: fixed = 240,
  tall,
  fill,
  from = 0,
  legend = true,
}: {
  label: string;
  days: string[];
  series: Series[];
  format?: (n: number) => string;
  height?: number;
  /** Takes the height its card has to spare, and never less than `height`. The card has to be a flex column. */
  tall?: boolean;
  /** Shades the space under each line. */
  fill?: boolean;
  /** Fades everything before this point, so the part someone picked stands out. */
  from?: number;
  legend?: boolean;
}) {
  const id = useId();
  const [at, setAt] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Drawn at its real width, so the labels are the same size on a phone and on a wide screen.
  const [W, setW] = useState(720);
  const [H, setH] = useState(0);
  const height = tall ? Math.max(fixed, H) : fixed;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => {
      if (el.clientWidth) setW(el.clientWidth);
      setH(el.clientHeight);
    };
    look();
    const eye = new ResizeObserver(look);
    eye.observe(el);
    return () => eye.disconnect();
  }, []);
  const R = 12,
    T = 12,
    B = 28;
  const ys = ticks(
      Math.max(1, ...series.flatMap((s) => s.values)),
      series.every((s) => s.values.every(Number.isInteger)),
    ),
    top = ys[ys.length - 1];
  const L = 18 + 7 * Math.max(...ys.map((v) => format(v).length));
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, days.length - 1),
    y = (v: number) => T + (1 - v / top) * (height - T - B);
  const every = Math.ceil(
    days.length / Math.max(2, Math.floor((W - L - R) / (W < 420 ? 56 : 92))),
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
    <figure className="k-chart-wrap" data-tall={tall || undefined}>
      {legend && series.length > 1 && (
        <div className="k-legend-row">
          {series.map((s, i) => (
            <span key={s.name}>
              <i style={{ background: s.color ?? INK[i] }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <div
        className="k-chart"
        ref={box}
        style={tall ? { minHeight: fixed } : undefined}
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
          {fill && (
            <defs>
              {series.map((s, n) => (
                <linearGradient
                  key={s.name}
                  id={`${id}${n}`}
                  x1="0"
                  x2="0"
                  y1="0"
                  y2="1"
                >
                  <stop
                    offset="0"
                    stopColor={s.color ?? INK[n]}
                    stopOpacity=".3"
                  />
                  <stop
                    offset="1"
                    stopColor={s.color ?? INK[n]}
                    stopOpacity="0"
                  />
                </linearGradient>
              ))}
            </defs>
          )}
          {series.map((s, n) => {
            const line = curve(s.values.map((v, i) => [x(i), y(v)]));
            return (
              <g key={s.name}>
                {fill && (
                  <path
                    d={`${line}L${x(s.values.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`}
                    fill={`url(#${id}${n})`}
                  />
                )}
                <path
                  d={line}
                  fill="none"
                  stroke={s.color ?? INK[n]}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </g>
            );
          })}
          {from > 0 && (
            <rect
              x={x(0) - 2}
              y={0}
              width={x(from) - x(0) + 2}
              height={height - B + 1}
              fill="var(--surface)"
              opacity=".66"
            />
          )}
          {at !== null &&
            series.map((s, n) => (
              <circle
                key={s.name}
                cx={x(at)}
                cy={y(s.values[at])}
                r="5"
                fill={s.color ?? INK[n]}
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

/** The shape of a number over time, for the foot of a small card. The card itself says the number. */
export function Spark({
  values,
  color = "var(--s1)",
}: {
  values: number[];
  color?: string;
}) {
  const id = useId(),
    top = Math.max(1, ...values),
    low = Math.min(...values) * 0.8;
  const line = curve(
    values.map((v, i) => [
      (i * 100) / Math.max(1, values.length - 1),
      38 - ((v - low) / (top - low || 1)) * 34,
    ]),
  );
  return (
    <svg
      className="k-spark"
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}L100 40L0 40Z`} fill={`url(#${id})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Parts of a whole as a ring, with the total in the middle. Best with two to four parts. */
export function Ring({
  label,
  items,
  total,
  note,
}: {
  label: string;
  items: { name: string; value: number; color: string }[];
  total: ReactNode;
  note?: ReactNode;
}) {
  const all = items.reduce((n, i) => n + i.value, 0) || 1,
    R = 54,
    C = 2 * Math.PI * R;
  const starts = items.map(
    (_, k) => items.slice(0, k).reduce((n, i) => n + i.value, 0) / all,
  );
  return (
    <div className="k-ring">
      <div>
        <svg
          viewBox="0 0 128 128"
          role="img"
          aria-label={`${label}: ${items.map((i) => `${i.name} ${i.value.toLocaleString("en-GB")}`).join(", ")}`}
        >
          <circle
            cx="64"
            cy="64"
            r={R}
            fill="none"
            stroke="var(--raise)"
            strokeWidth="13"
          />
          {items.map((i, k) => (
            <circle
              key={i.name}
              cx="64"
              cy="64"
              r={R}
              fill="none"
              stroke={i.color}
              strokeWidth="13"
              transform="rotate(-90 64 64)"
              strokeDasharray={`${Math.max(0, (i.value / all) * C - 2.5)} ${C}`}
              strokeDashoffset={-starts[k] * C - 1.25}
            />
          ))}
        </svg>
        <p>
          <strong>{total}</strong>
          {note && <span>{note}</span>}
        </p>
      </div>
      <ul aria-hidden>
        {items.map((i) => (
          <li key={i.name}>
            <i style={{ background: i.color }} />
            <span>{i.name}</span>
            <b>{i.value.toLocaleString("en-GB")}</b>
            <small>{Math.round((i.value / all) * 100)}%</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Columns, stacked when there is more than one part. Point at one, or tab to the chart and use the arrow keys, to read it. */
export function Columns({
  label,
  days,
  series,
  format = (n) => n.toLocaleString("en-GB"),
  height = 150,
}: {
  label: string;
  days: string[];
  series: Series[];
  format?: (n: number) => string;
  height?: number;
}) {
  const [at, setAt] = useState<number | null>(null);
  const totals = days.map((_, i) =>
      series.reduce((n, s) => n + s.values[i], 0),
    ),
    top = Math.max(1, ...totals),
    on = at ?? days.length - 1;
  return (
    <div className="k-cols">
      {/* Always says one column's numbers, so nothing jumps when people point at the chart. */}
      <p aria-hidden>
        <span>{days[on]}</span>
        {series.map((s, n) => (
          <span key={s.name}>
            <i style={{ background: s.color ?? INK[n] }} />
            {series.length > 1 && `${s.name} `}
            <b>{format(s.values[on])}</b>
          </span>
        ))}
      </p>
      <div
        className="plot"
        role="img"
        aria-label={`${label}. ${days.map((d, i) => `${d} ${format(totals[i])}`).join(", ")}`}
        tabIndex={0}
        style={{ height }}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
          if (d) {
            e.preventDefault();
            setAt(Math.max(0, Math.min(days.length - 1, on + d)));
          }
        }}
      >
        {days.map((d, i) => (
          <span
            key={d}
            data-on={i === on || undefined}
            onPointerEnter={() => setAt(i)}
          >
            {series
              .map((s, n) => (
                <i
                  key={s.name}
                  style={{
                    background: s.color ?? INK[n],
                    height: `${(s.values[i] / top) * 100}%`,
                  }}
                />
              ))
              .reverse()}
          </span>
        ))}
      </div>
      <div className="names" aria-hidden>
        {days.map((d, i) => (
          <span key={d} data-on={i === on || undefined}>
            {d}
          </span>
        ))}
      </div>
    </div>
  );
}
