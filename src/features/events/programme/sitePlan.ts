import type { SitePlan } from "../types";

export const PLAN_TYPES = "image/jpeg,image/png";
const LARGEST = 10 * 1024 * 1024;

/** As big as it can be on the map without losing an edge, in the middle. */
export function fit(wide: number, high: number) {
  const w = Math.min(100, (120 * wide) / high),
    h = (w * high) / wide;
  return { x: (100 - w) / 2, y: (120 - h) / 2, w, h };
}

/** Its size against the one it arrived at, 100 for the same. */
export const sizeOf = (p: SitePlan) =>
  Math.round((p.w / fit(p.w, p.h).w) * 100);

/** Bigger or smaller around its own middle. */
export function resize(p: SitePlan, size: number): Partial<SitePlan> {
  const w = (fit(p.w, p.h).w * size) / 100,
    h = (w * p.h) / p.w;
  return { x: p.x + (p.w - w) / 2, y: p.y + (p.h - h) / 2, w, h };
}

/** Never so far off the map that there's nothing left to grab. */
export const keepOn = (p: SitePlan, x: number, y: number) => ({
  x: Math.max(15 - p.w, Math.min(85, x)),
  y: Math.max(15 - p.h, Math.min(105, y)),
});

/**
 * Reads the picture they chose, or throws with what to do about it.
 * TODO(backend): upload it to the event's folder and keep its address; here it lasts until the page reloads.
 */
export async function readPlan(file: File, fade = 35): Promise<SitePlan> {
  const kind = file.type || file.name.split(".").pop()?.toLowerCase() || "";
  if (/pdf/.test(kind))
    throw new Error(
      "That’s a PDF. Save the page you want as a JPG or PNG, then add that.",
    );
  if (!/^(image\/)?(jpe?g|png)$/.test(kind))
    throw new Error("Choose a JPG or PNG.");
  if (file.size > LARGEST)
    throw new Error(
      `That picture is ${Math.ceil(file.size / 1024 / 1024)} MB. Choose one under 10 MB.`,
    );
  const src = URL.createObjectURL(file),
    img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(src);
    throw new Error(
      "We couldn’t open that picture. Save it again as a JPG or PNG.",
    );
  }
  return {
    src,
    name: file.name,
    fade,
    ...fit(img.naturalWidth, img.naturalHeight),
  };
}

/** A made-up site plan, so the page can be looked at with one on it. */
export const SAMPLE_PLAN: SitePlan = {
  name: "poui-tree-grounds.png",
  fade: 35,
  ...fit(1000, 1200),
  src: `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1200" width="1000" height="1200" font-family="Arial" font-size="24" fill="#333"><rect width="1000" height="1200" fill="#f4f2ea"/><path d="M0 1080H1000V1200H0Z" fill="#d9d5c8"/><path d="M0 1140H1000" stroke="#fff" stroke-width="6" stroke-dasharray="40 26"/><path d="M440 1080V960Q440 900 380 880L120 800V420Q120 330 210 320H800Q880 330 880 420V800L620 880Q560 900 560 960V1080" fill="none" stroke="#cfc9b8" stroke-width="44"/><path d="M250 400H750V790H250Z" fill="#cfe0b8" stroke="#8aa56a" stroke-width="4"/><path d="M40 40H960V240H40Z" fill="#bcd3a2" stroke="#8aa56a" stroke-width="4"/><g fill="#7fa05c"><circle cx="90" cy="300" r="26"/><circle cx="60" cy="560" r="32"/><circle cx="80" cy="940" r="30"/><circle cx="930" cy="310" r="28"/><circle cx="945" cy="620" r="34"/><circle cx="920" cy="930" r="30"/><circle cx="300" cy="960" r="24"/><circle cx="710" cy="970" r="26"/></g><g fill="none" stroke="#555" stroke-width="4"><rect x="20" y="20" width="960" height="1050"/><path d="M430 1070H570" stroke="#f4f2ea" stroke-width="10"/></g><text x="500" y="280" text-anchor="middle">Bank</text><text x="500" y="840" text-anchor="middle">Lawn</text><text x="500" y="1125" text-anchor="middle">Hillside Road</text></svg>`,
  )}`,
};
