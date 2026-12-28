import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { MapPin, Minus, Plus } from "lucide-react";

const TILE = 256;
type LatLng = [number, number];
const toPx = ([lat, lng]: LatLng, z: number) => {
  const size = TILE * 2 ** z;
  const s = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size,
  };
};
const toLatLng = (x: number, y: number, z: number): LatLng => {
  const size = TILE * 2 ** z;
  const n = Math.PI * (1 - (2 * y) / size);
  return [(180 / Math.PI) * Math.atan(Math.sinh(n)), (x / size) * 360 - 180];
};

/** A small street map with the pin in the middle. Give `onMove` and people drag the map under the pin to place it. */
export function PinMap({
  at,
  onMove,
  label,
  start = 15,
  className = "",
}: {
  at: LatLng;
  onMove?: (at: LatLng) => void;
  label: string;
  start?: number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number; id: number } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(start);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const eye = new ResizeObserver(() =>
      setSize({ w: el.clientWidth, h: el.clientHeight }),
    );
    eye.observe(el);
    return () => eye.disconnect();
  }, []);

  const mid = toPx(at, zoom);
  const cx = mid.x - (drag?.dx ?? 0);
  const cy = mid.y - (drag?.dy ?? 0);
  const left = cx - size.w / 2;
  const top = cy - size.h / 2;
  const tiles: { x: number; y: number }[] = [];
  if (size.w)
    for (let x = Math.floor(left / TILE); x * TILE < left + size.w; x++)
      for (let y = Math.floor(top / TILE); y * TILE < top + size.h; y++)
        if (y >= 0 && y < 2 ** zoom) tiles.push({ x, y });

  const nudge = (dx: number, dy: number) =>
    onMove?.(toLatLng(mid.x + dx, mid.y + dy, zoom));
  const keys = (e: KeyboardEvent) => {
    const by = {
      ArrowLeft: [-24, 0],
      ArrowRight: [24, 0],
      ArrowUp: [0, -24],
      ArrowDown: [0, 24],
    }[e.key];
    if (!by || !onMove || e.target !== e.currentTarget) return;
    e.preventDefault();
    nudge(by[0], by[1]);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!onMove || (e.target as HTMLElement).closest("button,a")) return;
    grab.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (grab.current?.id === e.pointerId)
      setDrag({
        dx: e.clientX - grab.current.x,
        dy: e.clientY - grab.current.y,
      });
  };
  const up = (e: PointerEvent) => {
    if (grab.current?.id !== e.pointerId) return;
    grab.current = null;
    if (drag) nudge(-drag.dx, -drag.dy);
    setDrag(null);
  };

  return (
    <div
      ref={box}
      className={`ev-map ${className}`}
      data-grab={onMove ? "" : undefined}
      data-held={drag ? "" : undefined}
      role={onMove ? "application" : "img"}
      aria-label={
        onMove ? `${label}. Use the arrow keys to move the pin.` : label
      }
      tabIndex={onMove ? 0 : undefined}
      onKeyDown={keys}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div className="tiles" aria-hidden>
        {tiles.map(({ x, y }) => {
          const n = 2 ** zoom;
          return (
            <img
              key={`${zoom}/${x}/${y}`}
              src={`https://tile.openstreetmap.org/${zoom}/${((x % n) + n) % n}/${y}.png`}
              alt=""
              draggable={false}
              style={{
                transform: `translate(${Math.round(x * TILE - left)}px, ${Math.round(y * TILE - top)}px)`,
              }}
            />
          );
        })}
      </div>
      <span className="pin" aria-hidden>
        <MapPin />
      </span>
      <div className="zoom">
        <button
          type="button"
          aria-label="Zoom in"
          disabled={zoom >= 18}
          onClick={() => setZoom((z) => Math.min(18, z + 1))}
        >
          <Plus aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          disabled={zoom <= 4}
          onClick={() => setZoom((z) => Math.max(4, z - 1))}
        >
          <Minus aria-hidden />
        </button>
      </div>
      <a
        className="credit"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        © OpenStreetMap contributors
      </a>
    </div>
  );
}
