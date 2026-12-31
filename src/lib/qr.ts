/**
 * A real QR code, so a ticket or a booking can be scanned (ISO 18004, bytes, medium error correction). Up to 106 characters,
 * which is plenty for a ticket code or a link. Gives rows of dark and light squares.
 */
const SIZES = [
  [26, 10, 1],
  [44, 16, 1],
  [70, 26, 1],
  [100, 18, 2],
  [134, 24, 2],
  [172, 16, 4],
]; // All the bytes, spare ones for each block, blocks.
const EXP: number[] = [],
  LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x = x & 128 ? (x << 1) ^ 0x11d : x << 1;
}
const times = (a: number, b: number) =>
  a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;

/** The extra bytes that let a scanner read it when part is dirty or folded. */
function spare(data: number[], n: number) {
  let by = [1];
  for (let i = 0; i < n; i++)
    by = [...by, 0].map((c, k) => c ^ (k ? times(by[k - 1], EXP[i]) : 0));
  const left = [...data, ...Array<number>(n).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const lead = left[i];
    if (lead)
      by.forEach((c, k) => {
        left[i + k] ^= times(c, lead);
      });
  }
  return left.slice(data.length);
}

export function qr(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)],
    v = SIZES.findIndex(([all, ec, n]) => all - ec * n >= bytes.length + 2) + 1;
  if (!v) throw new Error("Too long for a code");
  const [all, ec, blocks] = SIZES[v - 1],
    room = all - ec * blocks,
    size = 17 + v * 4;
  // What it says: "bytes", how many, then each one. The end is filled in the way scanners expect.
  const half = [
      4,
      bytes.length >> 4,
      bytes.length & 15,
      ...bytes.flatMap((b) => [b >> 4, b & 15]),
      0,
    ],
    data: number[] = [];
  for (let i = 0; i < half.length; i += 2)
    data.push((half[i] << 4) | (half[i + 1] ?? 0));
  for (let i = 0; data.length < room; i++) data.push(i % 2 ? 17 : 236);
  const each = room / blocks,
    parts = Array.from({ length: blocks }, (_, i) =>
      data.slice(i * each, (i + 1) * each),
    ),
    extra = parts.map((p) => spare(p, ec));
  const mix = (rows: number[][]) =>
      rows[0].flatMap((_, i) => rows.map((r) => r[i])),
    bits = [...mix(parts), ...mix(extra)].flatMap((b) =>
      [7, 6, 5, 4, 3, 2, 1, 0].map((k) => (b >> k) & 1),
    );

  const grid: (boolean | undefined)[][] = Array.from({ length: size }, () =>
    Array<boolean | undefined>(size).fill(undefined),
  );
  const put = (x: number, y: number, on: boolean) => {
    if (x >= 0 && y >= 0 && x < size && y < size) grid[y][x] = on;
  };
  /** A square inside a ring, for the three big corners and the small one. */
  const eye = (cx: number, cy: number, r: number) => {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const d = Math.max(Math.abs(x), Math.abs(y));
        put(cx + x, cy + y, r === 4 ? d !== 2 && d !== 4 : d !== 1);
      }
  };
  for (let i = 8; i < size - 8; i++) {
    put(i, 6, i % 2 === 0);
    put(6, i, i % 2 === 0);
  }
  if (v > 1) eye(size - 7, size - 7, 2);
  eye(3, 3, 4);
  eye(size - 4, 3, 4);
  eye(3, size - 4, 4);
  // Which pattern it's drawn with, twice over.
  const say = (i: number) => ((0x5412 >> i) & 1) === 1;
  for (let i = 0; i < 15; i++) {
    if (i < 6) put(8, i, say(i));
    else if (i < 8) put(8, i + 1, say(i));
    else if (i === 8) put(7, 8, say(i));
    else put(14 - i, 8, say(i));
    if (i < 8) put(size - 1 - i, 8, say(i));
    else put(8, size - 15 + i, say(i));
  }
  put(8, size - 8, true);
  // The bytes snake up and down in pairs of columns, from the bottom right.
  let at = 0;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i++) {
      const y = ((right + 1) & 2) === 0 ? size - 1 - i : i;
      for (const x of [right, right - 1])
        if (grid[y][x] === undefined)
          grid[y][x] = (bits[at++] === 1) !== ((x + y) % 2 === 0);
    }
  }
  return grid as boolean[][];
}
