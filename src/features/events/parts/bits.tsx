/* Small pieces several event pages share. */
import { useRef, type CSSProperties, type ReactNode } from "react";
import { ImagePlus } from "lucide-react";
import { LIVE } from "@/config/env";
import { Status } from "@/kit/kit";
import { qr } from "@/lib/qr";
import { LIBRARY } from "../media";
import { pct } from "../lib";
import { STATUS } from "../stats";
import type { Ev } from "../types";

export const EventStatus = ({ e }: { e: Ev }) => (
  <Status tone={STATUS[e.status].tone}>{STATUS[e.status].name}</Status>
);

/** How full something is. `held` shows as a lighter stretch after what's sold. */
export function Meter({
  value,
  held = 0,
  max,
  label,
}: {
  value: number;
  held?: number;
  max: number;
  label: string;
}) {
  return (
    <span className="ev-meter" role="img" aria-label={label}>
      <i
        style={{ transform: `scaleX(${pct(value + held, max) / 100})` }}
        data-held=""
      />
      <i style={{ transform: `scaleX(${pct(value, max) / 100})` }} />
    </span>
  );
}

/** A code to scan. Real events get a real one. The samples have a stand-in that only looks like one. */
export const QR = (code: {
  seed: string;
  className?: string;
  label?: string;
}) => (LIVE ? <RealQR {...code} /> : <SampleQR {...code} />);
function RealQR({
  seed,
  className = "",
  label = "Ticket code",
}: {
  seed: string;
  className?: string;
  label?: string;
}) {
  const rows = qr(seed);
  const size = rows.length + 4;
  return (
    <svg
      className={`ev-qr ${className}`}
      viewBox={`-2 -2 ${size} ${size}`}
      shapeRendering="crispEdges"
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      <rect x="-2" y="-2" width={size} height={size} fill="#fff" />
      <path
        d={rows
          .flatMap((row, y) => row.map((on, x) => on && `M${x} ${y}h1v1h-1z`))
          .filter(Boolean)
          .join("")}
      />
    </svg>
  );
}
function SampleQR({
  seed,
  className = "",
  label = "Sample ticket code",
}: {
  seed: string;
  className?: string;
  label?: string;
}) {
  let h = 9;
  let d = "";
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let y = 0; y < 21; y++)
    for (let x = 0; x < 21; x++) {
      h = (Math.imul(h, 1103515245) + 12345) >>> 0;
      if ((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)) continue;
      if ((h >>> 16) % 100 < 48) d += `M${x} ${y}h1v1h-1z`;
    }
  const eye = (x: number, y: number) =>
    `M${x} ${y}h7v7h-7zm1 1v5h5v-5zm1 1h3v3h-3z`;
  return (
    <svg
      className={`ev-qr ${className}`}
      viewBox="-2 -2 25 25"
      shapeRendering="crispEdges"
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      <rect x="-2" y="-2" width="25" height="25" fill="#fff" />
      <path d={d} />
      <path fillRule="evenodd" d={eye(0, 0) + eye(14, 0) + eye(0, 14)} />
    </svg>
  );
}

/** Pick a photo from the library, or add one. TODO(backend): upload it. */
export function PhotoPick({
  value,
  onPick,
}: {
  value: string;
  onPick: (src: string) => void;
}) {
  const own = !LIBRARY.some((p) => p.src === value);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="ev-photos" role="radiogroup" aria-label="Photo">
      <button
        type="button"
        className="add"
        onClick={() => input.current?.click()}
      >
        <ImagePlus aria-hidden />
        <span>Add a photo</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label="Add a photo"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(URL.createObjectURL(f));
        }}
      />
      {own && value && (
        <button type="button" role="radio" aria-checked aria-label="Your photo">
          <img src={value} alt="" />
        </button>
      )}
      {LIBRARY.map((p) => (
        <button
          key={p.src}
          type="button"
          role="radio"
          aria-checked={p.src === value}
          aria-label={p.name}
          onClick={() => onPick(p.src)}
        >
          <img src={p.src} alt="" loading="lazy" />
        </button>
      ))}
    </div>
  );
}

/** A phone around a preview. */
export const Phone = ({
  children,
  style,
  className = "",
}: {
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
}) => (
  <div className={`ev-phone ${className}`} style={style}>
    <div>{children}</div>
  </div>
);

/** A small heading with an optional action, for parts of a page that aren't in a card. */
export const Head = ({
  title,
  note,
  action,
}: {
  title: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
}) => (
  <div className="ev-head">
    <div>
      <h2 className="k-h2">{title}</h2>
      {note && <p className="k-soft mt-1.5 leading-relaxed">{note}</p>}
    </div>
    {action}
  </div>
);
