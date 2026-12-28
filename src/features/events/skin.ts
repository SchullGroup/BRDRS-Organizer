import type { CSSProperties } from "react";
import type { PageDesign } from "./types";

/* The same sums as the live site's areas/events/theme.ts, so the preview shows what people will see.
   TODO(shared): one package for both. */
type RGB = [number, number, number];
const parse = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const show = (c: RGB) =>
  `#${c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`;
const blend = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const light = (c: RGB) => {
  const [r, g, b] = c.map((x) => {
    const s = x / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: RGB, b: RGB) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const BLACK: RGB = [0, 0, 0];
const WHITE: RGB = [255, 255, 255];

/** Moves a colour towards black or white until it can be read on the page behind it. */
function readable(c: RGB, paper: RGB, min: number): RGB {
  const end = light(paper) > 0.35 ? BLACK : WHITE;
  for (let t = 0; t < 1; t += 0.05) {
    const next = blend(c, end, t);
    if (contrast(next, paper) >= min) return next;
  }
  return end;
}
export const textOn = (hex: string) =>
  contrast(parse(hex), WHITE) >= contrast(parse(hex), BLACK)
    ? "#ffffff"
    : "#000000";

export function skin(
  d: Pick<PageDesign, "accent" | "paper" | "look" | "glow" | "corner">,
): CSSProperties {
  const paper = parse(d.paper);
  const accent = parse(d.accent);
  const bright = d.look === "light";
  const text: RGB = bright ? [18, 16, 17] : WHITE;
  const crisp = d.corner === "crisp";
  return {
    "--v-paper": d.paper,
    "--v-text": show(text),
    "--v-surface": show(bright ? WHITE : blend(paper, WHITE, 0.085)),
    "--v-line": show(blend(paper, text, 0.16)),
    "--v-soft": show(
      readable(
        blend(text, paper, 0.32),
        bright ? paper : blend(paper, WHITE, 0.085),
        5,
      ),
    ),
    "--v-fill": d.accent,
    "--v-on": textOn(d.accent),
    "--v-ink": show(readable(accent, paper, 5)),
    "--v-g1": d.glow[0],
    "--v-g2": d.glow[1],
    "--v-r-lg": crisp ? "22px" : "44px",
    "--v-r": crisp ? "14px" : "30px",
  } as CSSProperties;
}

/** A page colour and glow that belong with an accent. */
export function mix(
  accent: string,
  look: PageDesign["look"],
): Pick<PageDesign, "accent" | "look" | "paper" | "glow"> {
  const c = parse(accent);
  const [r, g, b] = c;
  // Two neighbours of the accent: one warmer, one cooler.
  const near: RGB = [
    Math.min(255, r * 0.7 + 90),
    g * 0.55,
    Math.min(255, b * 0.8 + 40),
  ];
  return {
    accent,
    look,
    paper: show(
      look === "dark"
        ? blend([5, 4, 6], c, 0.05)
        : blend([238, 239, 241], c, 0.05),
    ),
    glow: [accent, show(near)],
  };
}
