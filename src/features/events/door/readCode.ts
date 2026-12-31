/* Reads the QR code on a ticket from a camera picture. Chrome on Android and Mac has this built in. Safari on an iPhone
   doesn't, and that's what half the door staff will be holding. Reads codes up to 41 squares across, far more than a ticket needs. */

interface Point {
  x: number;
  y: number;
}
/** One of the three big corner squares. */
interface Eye extends Point {
  size: number;
  hits: number;
}
interface Picture {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Dark or light, judged against what's around each spot, so a shadow across the ticket doesn't matter. */
function darkness({ data, width: w, height: h }: Picture) {
  const grey = new Uint8Array(w * h);
  const sum = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++)
    for (let x = 0, row = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const g = (data[i] * 77 + data[i + 1] * 151 + data[i + 2] * 28) >> 8;
      grey[y * w + x] = g;
      row += g;
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  const dark = new Uint8Array(w * h);
  const r = Math.max(8, Math.round(Math.min(w, h) / 8));
  for (let y = 0; y < h; y++) {
    const top = Math.max(0, y - r) * (w + 1);
    const low = Math.min(h, y + r + 1) * (w + 1);
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - r);
      const b = Math.min(w, x + r + 1);
      const all = sum[low + b] - sum[low + a] - sum[top + b] + sum[top + a];
      const area = ((low - top) / (w + 1)) * (b - a);
      dark[y * w + x] = grey[y * w + x] * area < all * 0.88 ? 1 : 0;
    }
  }
  return (x: number, y: number) => {
    const c = Math.round(x);
    const d = Math.round(y);
    return c >= 0 && d >= 0 && c < w && d < h ? dark[d * w + c] : -1;
  };
}
type At = ReturnType<typeof darkness>;

/** An eye crossed anywhere through its middle goes dark, light, dark, light, dark in the proportions 1, 1, 3, 1, 1. */
const fits = (runs: number[]) => {
  const one = runs.reduce((n, r) => n + r, 0) / 7;
  return (
    one >= 1 &&
    runs.every((r, i) =>
      i === 2
        ? Math.abs(r - 3 * one) < one * 1.6
        : r > 0 && Math.abs(r - one) < one * 0.65 + 0.5,
    )
  );
};
/** Walks both ways from a point. Says how far off the middle it was, and how big one square is that way. */
function cross(at: At, from: Point, dx: number, dy: number) {
  const runs = [0, 0, 0, 0, 0];
  const walk = (start: number, way: number, stages: number[]) => {
    let k = start;
    for (const s of stages)
      while (at(from.x + dx * k * way, from.y + dy * k * way) === 1 - (s % 2)) {
        runs[s]++;
        k++;
      }
  };
  walk(0, -1, [2, 1, 0]);
  const back = runs[2];
  walk(1, 1, [2, 3, 4]);
  return back && fits(runs)
    ? {
        off: (runs[2] - back - (back - 1)) / 2,
        size: runs.reduce((n, r) => n + r, 0) / 7,
      }
    : null;
}
function eyes(at: At, w: number, h: number) {
  const found: Eye[] = [];
  const check = (x: number, y: number) => {
    const down = cross(at, { x, y }, 0, 1);
    if (!down) return;
    const mid = { x, y: y + down.off };
    const along = cross(at, mid, 1, 0);
    if (!along) return;
    mid.x += along.off;
    if (!cross(at, mid, 1, 1)) return;
    const size = (down.size + along.size) / 2;
    const same = found.find(
      (e) => Math.hypot(e.x - mid.x, e.y - mid.y) < e.size * 2,
    );
    if (!same) found.push({ ...mid, size, hits: 1 });
    else {
      const n = same.hits++;
      same.x = (same.x * n + mid.x) / (n + 1);
      same.y = (same.y * n + mid.y) / (n + 1);
      same.size = (same.size * n + size) / (n + 1);
    }
  };
  for (let y = 1; y < h; y += 2) {
    const runs = [0, 0, 0, 0, 0];
    for (let x = 0, was = 0, n = 0; x <= w; x++) {
      const now = at(x, y);
      if (now === was) {
        n++;
        continue;
      }
      runs.shift();
      runs.push(n);
      if (was === 1 && fits(runs))
        check(x - runs[4] - runs[3] - (runs[2] + 1) / 2, y);
      was = now;
      n = 1;
    }
  }
  return found.sort((a, b) => b.hits - a.hits).slice(0, 8);
}

/** Every three that could be the corners of one code, likeliest first: top left, top right, bottom left. */
function corners(all: Eye[]) {
  const sets: { cost: number; at: [Eye, Eye, Eye] }[] = [];
  const far = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++)
      for (let k = j + 1; k < all.length; k++) {
        const three = [all[i], all[j], all[k]];
        const sizes = three.map((e) => e.size);
        if (Math.max(...sizes) > Math.min(...sizes) * 1.9) continue;
        // The longest side faces the top left.
        const [a, b, c] = three
          .map((e, n) => ({
            e,
            side: far(three[(n + 1) % 3], three[(n + 2) % 3]),
          }))
          .sort((p, q) => q.side - p.side)
          .map((x) => x.e);
        const ab = far(a, b);
        const ac = far(a, c);
        const cost =
          Math.abs(ab - ac) / Math.max(ab, ac) +
          Math.abs(1 - (ab * ab + ac * ac) / far(b, c) ** 2);
        if (cost > 1) continue;
        const turn = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        sets.push({ cost, at: turn > 0 ? [a, b, c] : [a, c, b] });
      }
  return sets.sort((p, q) => p.cost - q.cost).slice(0, 6);
}

/* ---------- What the squares say (ISO 18004) ---------- */
const EXP: number[] = [];
const LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = x & 128 ? (x << 1) ^ 0x11d : x << 1;
}
const times = (a: number, b: number) =>
  a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
const over = (a: number, b: number) =>
  a ? EXP[(LOG[a] - LOG[b] + 255) % 255] : 0;
/** What a row of numbers adds up to at x, the first being the smallest power. */
const value = (row: number[], x: number) =>
  row.reduceRight((n, c) => times(n, x) ^ c, 0);

/** Puts right what the camera misread, using the spare bytes at the end. False when there's too much. */
function mend(block: number[], spare: number) {
  const faults = () =>
    Array.from({ length: spare }, (_, i) =>
      block.reduce((n, c) => times(n, EXP[i]) ^ c, 0),
    );
  const sums = faults();
  if (sums.every((s) => !s)) return true;
  const where = Array<number>(spare + 1).fill(0);
  where[0] = 1;
  let old = [...where];
  let count = 0;
  for (let n = 0, gap = 1, last = 1; n < spare; n++, gap++) {
    let d = sums[n];
    for (let i = 1; i <= count; i++) d ^= times(where[i], sums[n - i]);
    if (!d) continue;
    const kept = [...where];
    for (let i = 0; i + gap <= spare; i++)
      where[i + gap] ^= times(over(d, last), old[i]);
    if (2 * count > n) continue;
    count = n + 1 - count;
    old = kept;
    last = d;
    gap = 0;
  }
  if (count > spare / 2) return false;
  const much = sums.map((_, i) =>
    sums
      .slice(0, i + 1)
      .reduce((n, s, j) => n ^ times(s, where[i - j] ?? 0), 0),
  );
  const slope = where.map((c, i) => (i % 2 ? c : 0)).slice(1);
  for (let i = 0; i < block.length; i++) {
    const x = EXP[(block.length - 1 - i) % 255];
    const back = over(1, x);
    if (value(where, back)) continue;
    const by = value(slope, back);
    if (!by) return false;
    block[i] ^= times(x, over(value(much, back), by));
  }
  return faults().every((s) => !s);
}

/** All the bytes in each size of code. */
const BYTES = [26, 44, 70, 100, 134, 172];
/** Spare bytes in each block and how many blocks, by how much damage the code can take: L, M, Q, H. */
const SPARE: [number, number][][] = [
  [
    [7, 1],
    [10, 1],
    [15, 1],
    [20, 1],
    [26, 1],
    [18, 2],
  ],
  [
    [10, 1],
    [16, 1],
    [26, 1],
    [18, 2],
    [24, 2],
    [16, 4],
  ],
  [
    [13, 1],
    [22, 1],
    [18, 2],
    [26, 2],
    [18, 4],
    [24, 4],
  ],
  [
    [17, 1],
    [28, 1],
    [22, 2],
    [16, 4],
    [22, 4],
    [28, 4],
  ],
];
const LEVEL = [1, 0, 3, 2];
const MASKS: ((x: number, y: number) => number)[] = [
  (x, y) => (x + y) % 2,
  (_, y) => y % 2,
  (x) => x % 3,
  (x, y) => (x + y) % 3,
  (x, y) => ((x / 3 + (y >> 1)) | 0) % 2,
  (x, y) => ((x * y) % 2) + ((x * y) % 3),
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2,
];
const FORMATS = Array.from({ length: 32 }, (_, data) => {
  let rest = data;
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >> 9) * 0x537);
  return ((data << 10) | rest) ^ 0x5412;
});

/** The level and pattern it was drawn with. Written twice, in case one is dirty. */
function format(dark: (x: number, y: number) => boolean, n: number) {
  const spots = [
    (i: number) =>
      i < 6 ? [8, i] : i < 8 ? [8, i + 1] : i === 8 ? [7, 8] : [14 - i, 8],
    (i: number) => (i < 8 ? [n - 1 - i, 8] : [8, n - 15 + i]),
  ];
  for (const spot of spots) {
    let bits = 0;
    for (let i = 0; i < 15; i++) {
      const [x, y] = spot(i);
      if (dark(x, y)) bits |= 1 << i;
    }
    const at = FORMATS.findIndex((f) => {
      let wrong = 0;
      for (let d = f ^ bits; d; d &= d - 1) wrong++;
      return wrong <= 3;
    });
    if (at >= 0) return { level: LEVEL[at >> 3], mask: MASKS[at & 7] };
  }
  return null;
}

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
function words(bytes: number[]) {
  let at = 0;
  const take = (n: number) => {
    let v = 0;
    for (; n > 0; n--, at++)
      v = (v << 1) | (((bytes[at >> 3] ?? 0) >> (7 - (at & 7))) & 1);
    return v;
  };
  let text = "";
  while (at + 4 <= bytes.length * 8) {
    const kind = take(4);
    if (!kind) return text;
    if (kind === 1)
      for (let n = take(10); n > 0; n -= 3)
        text += String(take(n > 2 ? 10 : n > 1 ? 7 : 4)).padStart(
          Math.min(n, 3),
          "0",
        );
    else if (kind === 2)
      for (let n = take(9); n > 0; n -= 2) {
        const v = take(n > 1 ? 11 : 6);
        text += n > 1 ? CHARS[(v / 45) | 0] + CHARS[v % 45] : CHARS[v];
      }
    else if (kind === 4)
      text += new TextDecoder().decode(
        Uint8Array.from({ length: take(8) }, () => take(8)),
      );
    else if (kind === 7) take(8);
    else return "";
  }
  return text;
}

function decode(dark: (x: number, y: number) => boolean, version: number) {
  const n = 17 + version * 4;
  const how = format(dark, n);
  if (!how) return "";
  const fixed = (x: number, y: number) =>
    (x < 9 && (y < 9 || y >= n - 8)) ||
    (x >= n - 8 && y < 9) ||
    x === 6 ||
    y === 6 ||
    (version > 1 && Math.abs(x - n + 7) < 3 && Math.abs(y - n + 7) < 3);
  const all = Array<number>(BYTES[version - 1]).fill(0);
  let at = 0;
  // The bytes snake up and down in pairs of columns, from the bottom right.
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i++) {
      const y = ((right + 1) & 2) === 0 ? n - 1 - i : i;
      for (const x of [right, right - 1])
        if (!fixed(x, y) && at < all.length * 8) {
          if (dark(x, y) !== (how.mask(x, y) === 0))
            all[at >> 3] |= 128 >> (at & 7);
          at++;
        }
    }
  }
  const [spare, count] = SPARE[how.level][version - 1];
  const room = all.length - spare * count;
  const short = (room / count) | 0;
  const blocks = Array.from({ length: count }, () => [] as number[]);
  let k = 0;
  for (let i = 0; i <= short; i++)
    blocks.forEach((b, j) => {
      if (i < short || j >= count - (room % count)) b.push(all[k++]);
    });
  for (let i = 0; i < spare; i++) blocks.forEach((b) => b.push(all[k++]));
  return blocks.every((b) => mend(b, spare))
    ? words(blocks.flatMap((b) => b.slice(0, -spare)))
    : "";
}

/** Where the fourth corner might be, in squares, nearest first. A tilted phone moves it. */
const NUDGES = Array.from({ length: 81 }, (_, i) => ({
  x: (i % 9) - 4,
  y: ((i / 9) | 0) - 4,
})).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));

export function readCode(picture: Picture): string {
  const at = darkness(picture);
  const found = eyes(at, picture.width, picture.height);
  for (const {
    at: [a, b, c],
  } of corners(found)) {
    const apart = Math.hypot(b.x - a.x, b.y - a.y);
    const [dx, dy] = [(b.x - a.x) / apart, (b.y - a.y) / apart];
    const sizes = [a, b]
      .map((e) => cross(at, e, dx, dy)?.size)
      .filter((s) => s !== undefined);
    if (!sizes.length) continue;
    const one = sizes.reduce((n, s) => n + s, 0) / sizes.length;
    const guess = Math.round((apart / one + 7 - 17) / 4);
    for (const version of [guess, guess - 1, guess + 1]) {
      if (version < 1 || version > BYTES.length) continue;
      const span = 10 + version * 4;
      for (const nudge of NUDGES) {
        const right = 1 + nudge.x / span;
        const down = 1 + nudge.y / span;
        const d = {
          x: a.x + (b.x - a.x) * right + (c.x - a.x) * down,
          y: a.y + (b.y - a.y) * right + (c.y - a.y) * down,
        };
        const text = decode(squares(at, a, b, c, d, span), version);
        if (text) return text;
      }
    }
  }
  return "";
}

/** Finds each square in the picture, however the ticket is held, and takes a vote on whether it's dark. */
function squares(at: At, a: Point, b: Point, c: Point, d: Point, span: number) {
  const [x1, y1, x2, y2] = [b.x - d.x, b.y - d.y, c.x - d.x, c.y - d.y];
  const [sx, sy] = [a.x - b.x + d.x - c.x, a.y - b.y + d.y - c.y];
  const flat = x1 * y2 - x2 * y1;
  const g = (sx * y2 - x2 * sy) / flat;
  const h = (x1 * sy - sx * y1) / flat;
  const spot = (x: number, y: number) => {
    const s = (x - 3) / span;
    const t = (y - 3) / span;
    const by = g * s + h * t + 1;
    return at(
      ((b.x - a.x + g * b.x) * s + (c.x - a.x + h * c.x) * t + a.x) / by,
      ((b.y - a.y + g * b.y) * s + (c.y - a.y + h * c.y) * t + a.y) / by,
    );
  };
  return (x: number, y: number) =>
    [
      [0, 0],
      [0.22, 0],
      [-0.22, 0],
      [0, 0.22],
      [0, -0.22],
    ].filter(([i, j]) => spot(x + i, y + j) === 1).length > 2;
}
