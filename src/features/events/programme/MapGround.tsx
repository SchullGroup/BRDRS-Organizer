import { useId } from "react";
import type { Ev, MapPlace } from "../types";
import { block, TALL, type View } from "./tilt";

const box = (p: MapPlace) => ({
  x: p.x - p.w / 2,
  y: p.y - p.h / 2,
  w: p.w,
  h: p.h,
});

/** Everything on the map that isn't pressed: the ground or their own site plan, and in 3D the blocks standing on it. */
export function MapGround({
  plan,
  places,
  view,
  on,
}: {
  plan: Ev["plan"];
  places: MapPlace[];
  view: View;
  on: string | null;
}) {
  const id = useId();
  const { own } = plan,
    sheet = "M3 0H97Q100 0 100 3V117Q100 120 97 120H3Q0 120 0 117V3Q0 0 3 0Z",
    ground = own ? sheet : plan.ground;
  // The furthest away is drawn first, so what's in front of it covers it.
  const standing = view.t
    ? [...places].sort((a, b) => view.to(a.x, a.y)[1] - view.to(b.x, b.y)[1])
    : [];
  return (
    <svg viewBox="0 0 100 120" aria-hidden>
      <defs>
        <clipPath id={`${id}-sheet`}>
          <path d={sheet} />
        </clipPath>
        <linearGradient id={`${id}-shade`}>
          <stop offset="0" stopColor="#000" stopOpacity="0.12" />
          <stop offset="1" stopColor="#000" stopOpacity="0.46" />
        </linearGradient>
      </defs>
      {view.t > 0 && (
        <path
          className="ground under"
          d={ground}
          transform={`translate(0 ${1.8 * view.t}) ${view.matrix}`}
        />
      )}
      <g transform={view.matrix}>
        <path className="ground" d={ground} />
        {own ? (
          <image
            href={own.src}
            x={own.x}
            y={own.y}
            width={own.w}
            height={own.h}
            opacity={1 - own.fade / 100}
            preserveAspectRatio="none"
            clipPath={`url(#${id}-sheet)`}
          />
        ) : (
          plan.lines && <path className="lines" d={plan.lines} />
        )}
      </g>
      {standing.map((p) => {
        const tall = TALL[p.kind];
        if (!p.w) {
          const [x, y] = view.to(p.x, p.y),
            [, top] = view.to(p.x, p.y, tall);
          return (
            <g key={p.id} className="pole">
              <ellipse cx={x} cy={y} rx={1.7} ry={1.1} />
              <path d={`M${x} ${y}V${top}`} />
            </g>
          );
        }
        const { roof, sides } = block(
          view,
          box(p),
          tall,
          Math.min(2.4, p.w / 5),
        );
        return (
          <g
            key={p.id}
            className="block"
            data-kind={p.kind}
            data-on={p.id === on || undefined}
          >
            <path className="sides" d={sides} />
            <path d={sides} fill={`url(#${id}-shade)`} />
            <path className="roof" d={roof} />
          </g>
        );
      })}
    </svg>
  );
}
