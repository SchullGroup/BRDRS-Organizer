import { clock } from "../lib";
import type { Ev, Session } from "../types";

export const mins = (t: string) =>
  Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const hhmm = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** Nights that run past midnight: a set at 1am belongs to the night before, so it sits after the 11pm one. */
const lateNight = (e: Ev) =>
  !!e.start &&
  !!e.end &&
  e.end.slice(11, 13) < "08" &&
  e.end.slice(0, 10) > e.start.slice(0, 10);
/** Minutes since midnight at the start of the event day. */
export const startOf = (e: Ev, s: Pick<Session, "start">) => {
  const m = mins(s.start);
  return lateNight(e) &&
    m < 480 &&
    m < mins((e.start ?? "T00:00").slice(11, 16))
    ? m + 1440
    : m;
};
export const endOf = (e: Ev, s: Pick<Session, "start" | "end">) => {
  const from = startOf(e, s);
  const m = mins(s.end);
  const to = m + 1440 * Math.floor(from / 1440);
  return to > from ? to : to + 1440;
};
/** Ends before it starts. Finishing after midnight is fine, up to eight hours on. */
export const backwards = (e: Ev, s: Pick<Session, "start" | "end">) =>
  mins(s.end) === mins(s.start) || endOf(e, s) - startOf(e, s) > 480;
/** Anything that can't happen: two things in one room, or one person in two rooms. */
export function clashes(e: Ev, s: Session): string[] {
  const same = e.sessions.filter(
    (o) =>
      o.id !== s.id &&
      o.day === s.day &&
      startOf(e, o) < endOf(e, s) &&
      startOf(e, s) < endOf(e, o),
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
