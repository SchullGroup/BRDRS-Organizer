/* What the Check-in page shows and does. For a real event the backend counts everyone and is asked again every few seconds. */
import { useCallback, useEffect, useRef, useState } from "react";
import { LIVE } from "@/config/env";
import { api } from "@/services/api/client";
import {
  arrivals,
  doorDay,
  expected,
  guestName,
  inside,
  tierName,
} from "../stats";
import { edit, type Change } from "../store";
import type { DoorHand, Ev } from "../types";
import { isOn, type Stamp } from "./spots";

interface Latest extends Stamp {
  /** Null for someone who can't open the guest list. */
  code: string | null;
  name: string | null;
  tier: string;
}
interface Counts {
  practice: boolean;
  expected: number;
  in: number;
  gates: { gate: string; in: number }[];
  spots: { spot: string; count: number }[];
  /** Half hours that had anyone in them. */
  arrivals: { at: string; in: number }[];
  /** Let in twice by phones that had no signal. */
  conflicts: ({ name: string | null } & Stamp)[];
  latest: Latest[];
}
export interface Desk {
  /** Scans on this day count now. */
  on: boolean;
  due: number;
  here: number;
  gates: { name: string; value: number }[];
  /** People in each half hour, with none left out. */
  flow: { times: string[]; values: number[] };
  latest: Latest[];
  twice: Counts["conflicts"];
  visits: (spot: string) => number;
  team: DoorHand[];
}

function sample(e: Ev, day: string): Desk {
  const here = inside(e, day);
  return {
    on: isOn(e) && day === doorDay(e),
    due: expected(e, day).length,
    here: here.length,
    gates: e.gates.map((g) => ({
      name: g,
      value: here.filter((x) => x.in[day].gate === g).length,
    })),
    flow: arrivals(e, day),
    latest: here
      .sort((a, b) => b.in[day].at.localeCompare(a.in[day].at))
      .slice(0, 7)
      .map((g) => ({
        ...g.in[day],
        code: g.code,
        name: guestName(g),
        tier: tierName(e, g.tier),
      })),
    twice: [],
    visits: (spot) => Object.keys(e.went[spot] ?? {}).length,
    team: e.door,
  };
}
const slot = (at: string) => {
  const [h, m] = at.split(":").map(Number);
  return h * 2 + (m >= 30 ? 1 : 0);
};
function flowOf(rows: Counts["arrivals"]): Desk["flow"] {
  if (!rows.length) return { times: [], values: [] };
  // From the half hour before, so there's a line to see as soon as the first people are in.
  const first = (slot(rows[0].at) + 47) % 48;
  // A night that runs past midnight carries on from 11.30pm to 12am.
  const after = (at: string) => (slot(at) - first + 48) % 48;
  const values = Array.from({ length: after(rows.at(-1)!.at) + 1 }, () => 0);
  rows.forEach((r) => (values[after(r.at)] = r.in));
  return {
    values,
    times: values.map((_, i) => {
      const s = (first + i) % 48;
      return `${Math.floor(s / 2)}:${s % 2 ? "30" : "00"}`;
    }),
  };
}
const real = (c: Counts, team: DoorHand[]): Desk => ({
  on: !c.practice,
  due: c.expected,
  here: c.in,
  gates: c.gates.map((g) => ({ name: g.gate, value: g.in })),
  flow: flowOf(c.arrivals),
  latest: c.latest,
  twice: c.conflicts,
  visits: (spot) => c.spots.find((s) => s.spot === spot)?.count ?? 0,
  team,
});

const OFTEN = 12_000;
/** `cut` when the last try failed, so what's showing may be old. */
export function useDesk(e: Ev, day: string) {
  const [got, setGot] = useState<{ day: string; desk: Desk } | null>(null);
  const [cut, setCut] = useState(false);
  const turn = useRef(0);
  const { id } = e;
  const again = useCallback(async () => {
    if (!LIVE) return;
    const mine = ++turn.current;
    const at = `/organiser/events/${id}/door`;
    const [counts, team] = await Promise.allSettled([
      api.get<Counts | null>(`${at}/counts`, { query: { day } }),
      api.get<DoorHand[]>(`${at}/passes`),
    ]);
    if (turn.current !== mine) return;
    const ok = counts.status === "fulfilled" && team.status === "fulfilled";
    setCut(!ok);
    if (ok)
      setGot({
        day,
        desk: real(counts.value ?? EMPTY, team.value),
      });
  }, [id, day]);
  useEffect(() => {
    if (!LIVE) return;
    const look = () => document.visibilityState === "visible" && void again();
    look();
    const t = setInterval(look, OFTEN);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", look);
    };
  }, [again]);
  /** Makes one change to the door team: asks the backend, or changes the sample. */
  const change = useCallback(
    async <T>(ask: (at: string) => Promise<T>, to: Change) => {
      if (!LIVE) return void edit(id, to);
      const said = await ask(`/organiser/events/${id}/door`);
      await again();
      return said;
    },
    [id, again],
  );
  return {
    desk: LIVE ? (got?.day === day ? got.desk : null) : sample(e, day),
    cut,
    again,
    change,
  };
}
export type ChangeDoor = ReturnType<typeof useDesk>["change"];
/** An event without dates has nobody to count. */
const EMPTY: Counts = {
  practice: true,
  expected: 0,
  in: 0,
  gates: [],
  spots: [],
  arrivals: [],
  conflicts: [],
  latest: [],
};
