/* The sums behind the 3D map: the same 100 by 120 plan, turned a little and laid back, with its blocks standing up.
   It's drawn flat from above at an angle (no vanishing point), so one matrix moves the ground and any picture on it,
   and a place on the screen can be turned back into a place on the plan while something is dragged. */
import { useEffect, useRef, useState } from "react";
import type { PlaceKind } from "../types";

type Point = [x: number, y: number];

const TURN = (-15 * Math.PI) / 180;
/** How much of its depth you still see once it's laid back. */
const LIE = 0.76;
const SIZE = 0.84;

/** How tall each kind of place stands, in the plan's own units. */
export const TALL: Record<PlaceKind, number> = {
  stage: 12,
  food: 6.5,
  stand: 5.5,
  help: 6.5,
  toilet: 6.5,
  way: 9,
};

export interface View {
  /** 0 is flat, 1 is 3D, and in between while it swings. */
  t: number;
  /** Where a place on the plan lands on the screen, `up` off the ground. */
  to: (x: number, y: number, up?: number) => Point;
  /** The place on the ground under a point on the screen. */
  from: (x: number, y: number) => Point;
  /** The ground's own transform, for SVG. */
  matrix: string;
}

export function viewAt(t: number): View {
  const c = Math.cos(TURN * t),
    n = Math.sin(TURN * t),
    k = 1 - (1 - LIE) * t,
    s = 1 - (1 - SIZE) * t,
    lift = s * t,
    midY = 60 + 5 * t;
  return {
    t,
    to: (x, y, up = 0) => [
      50 + s * ((x - 50) * c - (y - 60) * n),
      midY + s * k * ((x - 50) * n + (y - 60) * c) - up * lift,
    ],
    from: (X, Y) => {
      const a = (X - 50) / s,
        b = (Y - midY) / (s * k);
      return [50 + a * c + b * n, 60 - a * n + b * c];
    },
    matrix: `matrix(${s * c} ${s * k * n} ${-s * n} ${s * k * c} ${50 - s * (50 * c - 60 * n)} ${midY - s * k * (50 * n + 60 * c)})`,
  };
}

/** The outline of a block with rounded corners, x and y at its top left. */
function outline(x: number, y: number, w: number, h: number, r: number) {
  const q = Math.min(r, w / 2, h / 2),
    steps = 5,
    points: Point[] = [];
  const corners: [number, number, number][] = [
    [x + w - q, y + q, -90],
    [x + w - q, y + h - q, 0],
    [x + q, y + h - q, 90],
    [x + q, y + q, 180],
  ];
  for (const [cx, cy, from] of corners)
    for (let i = 0; i <= steps; i++) {
      const a = ((from + (90 * i) / steps) * Math.PI) / 180;
      points.push([cx + q * Math.cos(a), cy + q * Math.sin(a)]);
    }
  return points;
}

/** The smallest shape with no dents that holds every point. */
function hull(points: Point[]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0)
          break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

const path = (points: Point[]) =>
  `M${points.map((p) => p.map((n) => n.toFixed(2)).join(" ")).join("L")}Z`;

/** A block standing on the plan: its whole shape, for the sides, and its roof. */
export function block(
  v: View,
  box: { x: number; y: number; w: number; h: number },
  tall: number,
  r: number,
) {
  const edge = outline(box.x, box.y, box.w, box.h, r),
    roof = edge.map(([x, y]) => v.to(x, y, tall)),
    base = edge.map(([x, y]) => v.to(x, y));
  return { roof: path(roof), sides: path(hull([...roof, ...base])) };
}

const HOW_LONG = 380;
const out = (n: number) => 1 - (1 - n) ** 4;

/** Swings between flat (0) and 3D (1). With reduced motion it's simply there. */
export function useSwing(to: 0 | 1) {
  const [t, setT] = useState<number>(to);
  const now = useRef<number>(to);
  useEffect(() => {
    if (now.current === to) return;
    const from = now.current,
      began = performance.now(),
      long = matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : HOW_LONG;
    let frame = requestAnimationFrame(function step(at) {
      const done = long ? Math.min(1, Math.max(0, at - began) / long) : 1;
      now.current = done === 1 ? to : from + (to - from) * out(done);
      setT(now.current);
      if (done < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [to]);
  return t;
}
