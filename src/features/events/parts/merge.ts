/* For a form open on something other people can change too. */

/** The backend keeps the same things in an order of its own. */
const sorted = (_: string, x: unknown) =>
  x && typeof x === "object" && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)))
    : x;
export const same = (a: unknown, b: unknown) =>
  JSON.stringify(a, sorted) === JSON.stringify(b, sorted);

/** What they haven't touched since `was` follows `now`. What they have stays as they left it. */
export const follow = <T extends object>(mine: T, was: T, now: T): T => {
  const next = { ...mine };
  for (const k of Object.keys({ ...mine, ...now }) as (keyof T)[])
    if (same(mine[k], was[k])) next[k] = now[k];
  return next;
};

/** Only what they changed. */
export const changed = <T extends object>(mine: T, was: T) =>
  Object.fromEntries(
    Object.entries(mine).filter(([k, x]) => !same(x, was[k as keyof T])),
  ) as Partial<T>;
