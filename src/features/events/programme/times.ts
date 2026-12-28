import { clock } from "../lib";
import type { Ev, Session } from "../types";

export const mins = (t: string) =>
  Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const hhmm = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** Anything that can't happen: two things in one room, or one person in two rooms. */
export function clashes(e: Ev, s: Session): string[] {
  const same = e.sessions.filter(
    (o) =>
      o.id !== s.id &&
      o.day === s.day &&
      mins(o.start) < mins(s.end) &&
      mins(s.start) < mins(o.end),
  );
  return same.flatMap((o) => {
    const both = o.people
      .filter((p) => s.people.includes(p))
      .map((p) => e.people.find((x) => x.id === p)?.name)
      .filter(Boolean);
    return [
      ...(o.room === s.room
        ? [
            `${o.title} is in ${o.room} from ${clock(o.start)} to ${clock(o.end)}`,
          ]
        : []),
      ...both.map((n) => `${n} is also in ${o.title} at ${clock(o.start)}`),
    ];
  });
}
