import { clock } from "../lib";
import type { Ev, Guest } from "../types";

/** Somewhere badges get scanned: a gate, a session's door or a vendor's stand. */
export interface Spot {
  id: string;
  kind: "gate" | "session" | "stand";
  name: string;
  note: string;
  /** Sessions happen on one day. Gates and stands are there every day. */
  day?: string;
}
export type Stamp = { at: string; gate: string };

export const gates = (e: Ev): Spot[] =>
  e.gates.map((g) => ({ id: g, kind: "gate", name: g, note: "" }));
export const sessions = (e: Ev, day?: string): Spot[] =>
  e.sessions
    .filter((s) => !day || s.day === day)
    .sort((a, b) => `${a.day}${a.start}`.localeCompare(`${b.day}${b.start}`))
    .map((s) => ({
      id: `session:${s.id}`,
      kind: "session",
      name: s.title,
      note: [s.room, clock(s.start)].filter(Boolean).join(", "),
      day: s.day,
    }));
export const stands = (e: Ev): Spot[] =>
  e.stands
    .filter((s) => s.state === "confirmed")
    .map((s) => ({
      id: `stand:${s.id}`,
      kind: "stand",
      name: s.name,
      note: s.stand ? `Stand ${s.stand}` : "",
    }));

export const findSpot = (e: Ev, id: string | null) =>
  [...gates(e), ...sessions(e), ...stands(e)].find((s) => s.id === id);
/** What to call the place a member of door staff is on. */
export const spotName = (e: Ev, id: string) => findSpot(e, id)?.name ?? id;

/** When someone was scanned here, if they have been. */
export const stamp = (
  e: Ev,
  spot: Spot,
  g: Guest,
  day: string,
): Stamp | undefined => {
  if (spot.kind === "gate") return g.in[day];
  const at = e.went[spot.id]?.[g.code];
  return at ? { at, gate: spot.name } : undefined;
};
export const visits = (e: Ev, spot: Spot) =>
  Object.keys(e.went[spot.id] ?? {}).length;
