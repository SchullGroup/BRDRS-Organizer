/* The organiser's own site plan on the venue map: adding it, and moving, sizing and fading it. */
import {
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { ImageUp, Trash2, X } from "lucide-react";
import { Btn } from "@/kit/kit";
import type { SitePlan } from "../types";
import { keepOn, PLAN_TYPES, readPlan, resize, sizeOf } from "./sitePlan";

function useChoose(fade: number | undefined, onPick: (p: SitePlan) => void) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const take = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      onPick(await readPlan(file, fade));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return {
    error,
    take,
    open: () => input.current?.click(),
    field: (
      <input
        ref={input}
        type="file"
        accept={`${PLAN_TYPES},.pdf`}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    ),
  };
}

/** The row above the things you can add. */
export function OwnPlanRow({
  own,
  onPick,
  onOpen,
}: {
  own: SitePlan | undefined;
  onPick: (p: SitePlan) => void;
  onOpen: () => void;
}) {
  const { error, take, open, field } = useChoose(undefined, onPick);
  const [over, setOver] = useState(false);
  const drop = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(false);
      void take(e.dataTransfer.files[0]);
    },
  };
  return (
    <div className="ev-ownplan">
      {field}
      <button
        type="button"
        data-over={over || undefined}
        onClick={own ? onOpen : open}
        {...(!own && drop)}
      >
        <i>{own ? <img src={own.src} alt="" /> : <ImageUp aria-hidden />}</i>
        <span>
          <b>{own ? "Your site plan" : "Upload your own site plan"}</b>
          <small>
            {own ? "Move it, size it or fade it" : "JPG or PNG, up to 10 MB"}
          </small>
        </span>
      </button>
      {error && (
        <p role="alert" className="ev-ownerr">
          {error}
        </p>
      )}
    </div>
  );
}

/** Its own settings, where a place's would be. */
export function OwnPlanEditor({
  own,
  onChange,
  onRemove,
  onDone,
  flat,
}: {
  /** It's only dragged on the flat map. */
  flat: boolean;
  own: SitePlan;
  onChange: (change: Partial<SitePlan>) => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  const { error, open, field } = useChoose(own.fade, onChange);
  return (
    <div className="k-form ev-form gap-5!">
      {field}
      <div className="flex items-center justify-between">
        <h2 className="k-h2">Your site plan</h2>
        <button
          type="button"
          className="k-x"
          aria-label="Done with the site plan"
          onClick={onDone}
        >
          <X aria-hidden />
        </button>
      </div>
      <p className="k-soft -mt-2 leading-relaxed">
        {flat
          ? "Drag it until the paths line up with your blocks. Pull a corner to size it."
          : "Go back to 2D to drag it into place."}
      </p>
      <div className="ev-ranges">
        <label>
          Size
          <input
            type="range"
            min={30}
            max={250}
            value={sizeOf(own)}
            aria-valuetext={`${sizeOf(own)}%`}
            onChange={(e) => onChange(resize(own, Number(e.target.value)))}
          />
        </label>
        <label>
          Fade
          <input
            type="range"
            min={0}
            max={90}
            value={own.fade}
            aria-valuetext={`${own.fade}%`}
            onChange={(e) => onChange({ fade: Number(e.target.value) })}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="ev-ownerr">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Btn kind="soft" small onClick={open}>
          <ImageUp aria-hidden />
          Replace it
        </Btn>
        <Btn kind="ghost" small onClick={onRemove}>
          <Trash2 aria-hidden />
          Remove it
        </Btn>
      </div>
    </div>
  );
}

const CORNERS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;
const STEPS: Record<string, [number, number] | undefined> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** The frame round the picture while it's being placed. */
export function OwnPlanFrame({
  own,
  map,
  onChange,
}: {
  own: SitePlan;
  map: RefObject<HTMLDivElement | null>;
  onChange: (change: Partial<SitePlan>) => void;
}) {
  const grab = useRef<{ dx: number; dy: number } | null>(null),
    pull = useRef<{ x: number; y: number; left: boolean; up: boolean } | null>(
      null,
    );
  const at = (e: PointerEvent) => {
    const r = map.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 100,
      y: ((e.clientY - r.top) / r.height) * 120,
    };
  };
  const move = (e: PointerEvent) => {
    const to = at(e),
      c = pull.current;
    if (c) {
      // The corner across from it stays where it is, and the picture keeps its shape.
      const w = Math.max(
          20,
          Math.min(
            250,
            Math.max(
              c.left ? c.x - to.x : to.x - c.x,
              ((c.up ? c.y - to.y : to.y - c.y) * own.w) / own.h,
            ),
          ),
        ),
        h = (w * own.h) / own.w;
      onChange({
        w,
        h,
        x: c.left ? c.x - w : c.x,
        y: c.up ? c.y - h : c.y,
      });
    } else if (grab.current)
      onChange(keepOn(own, to.x + grab.current.dx, to.y + grab.current.dy));
  };
  const drop = () => {
    grab.current = null;
    pull.current = null;
  };
  const keys = (e: KeyboardEvent) => {
    const by = STEPS[e.key];
    if (!by) return;
    e.preventDefault();
    onChange(keepOn(own, own.x + by[0], own.y + by[1]));
  };
  return (
    <div
      className="ev-ownframe"
      style={{
        left: `${own.x}%`,
        top: `${(own.y / 120) * 100}%`,
        width: `${own.w}%`,
        height: `${(own.h / 120) * 100}%`,
      }}
      role="group"
      tabIndex={0}
      aria-label="Your site plan. Press the arrow keys to move it."
      onKeyDown={keys}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const from = at(e);
        grab.current = { dx: own.x - from.x, dy: own.y - from.y };
      }}
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={drop}
    >
      {CORNERS.map(([right, low]) => (
        <span
          key={`${right}${low}`}
          aria-hidden
          data-lean={right === low ? "down" : "up"}
          style={{ left: `${right * 100}%`, top: `${low * 100}%` }}
          onPointerDown={() => {
            pull.current = {
              x: own.x + (right ? 0 : own.w),
              y: own.y + (low ? 0 : own.h),
              left: !right,
              up: !low,
            };
          }}
        />
      ))}
    </div>
  );
}
