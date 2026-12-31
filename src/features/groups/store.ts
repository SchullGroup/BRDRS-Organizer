/* Two things live here. The sample trips, for looking at a page in a state that's hard to reach (?show=, ?as=co, ?step=),
   and what's been loaded about real trips: who has paid, when, and how. */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "react-router-dom";
import { LIVE } from "@/config/env";
import { inState, isShow, TEMPLATES, TRIPS, type Show } from "./data";
import { today } from "./lib";
import { groupsService, type Payments } from "./service";
import type { GroupTrip, Person, Template } from "./types";

interface State {
  trips: Record<string, GroupTrip>;
  mine: Template[];
  /** By trip id; null when the backend can't say. */
  payments: Record<string, Payments | null>;
}
const KEPT = "brdrs-organizer-templates";
/** The demo keeps templates in this browser; a real account keeps its own. */
const keptTemplates = (): Template[] => {
  try {
    return JSON.parse(localStorage.getItem(KEPT) ?? "[]") as Template[];
  } catch {
    return [];
  }
};
let state: State = { trips: {}, mine: keptTemplates(), payments: {} };
const seeds = new Map<string, GroupTrip>(),
  heard = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  heard.forEach((f) => f());
};
const use = <T>(pick: (s: State) => T) =>
  useSyncExternalStore(
    (f) => {
      heard.add(f);
      return () => heard.delete(f);
    },
    () => pick(state),
  );

const read = (key: string): GroupTrip | undefined => {
  const kept = state.trips[key] ?? seeds.get(key);
  if (kept) return kept;
  const [id, show] = key.split("~"),
    base = TRIPS.find((t) => t.id === id);
  if (!base) return undefined;
  const t = show ? inState(base, show as Show) : base;
  seeds.set(key, t);
  return t;
};
/** Whether the address asks for a sample rather than the real trip. */
export const isSample = (q: URLSearchParams) =>
  !LIVE &&
  (isShow(q.get("show")) ||
    ["loading", "missing", "made"].includes(q.get("show") ?? "") ||
    q.get("as") === "co" ||
    q.has("step"));

/** The sample trip in the address, in the state asked for with ?show=. `key` is what the edits below take. */
export function useSampleTrip(id: string) {
  const [q] = useSearchParams(),
    show = q.get("show"),
    key = isShow(show) ? `${id}~${show}` : id;
  return { trip: use(() => read(key)), key };
}

export const usePayments = (tripId: string) => use((s) => s.payments[tripId]);
export const loadPayments = async (tripId: string) => {
  const payments = await groupsService.payments(tripId);
  set({ payments: { ...state.payments, [tripId]: payments } });
};
export const edit = (key: string, fn: (t: GroupTrip) => Partial<GroupTrip>) => {
  const t = read(key);
  if (t) set({ trips: { ...state.trips, [key]: { ...t, ...fn(t) } } });
};
export const editPerson = (
  key: string,
  id: string,
  fn: (p: Person) => Partial<Person>,
) =>
  edit(key, (t) => ({
    people: t.people.map((p) => (p.id === id ? { ...p, ...fn(p) } : p)),
  }));
export const remind = (key: string, ids: string[]) =>
  edit(key, (t) => ({
    people: t.people.map((p) =>
      ids.includes(p.id) ? { ...p, reminded: today() } : p,
    ),
  }));

/** Yours, then ours. `mine` is null until yours have loaded. */
export function useTemplates() {
  const kept = use((s) => s.mine),
    [saved, setSaved] = useState<Template[] | null>(null),
    [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    if (!LIVE) return;
    groupsService.templates().then(
      (list) => {
        setSaved(list);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(load, [load]);
  const mine = LIVE ? saved : kept;
  return { mine, all: [...(mine ?? []), ...TEMPLATES], failed, load };
}
const keep = (mine: Template[]) => {
  set({ mine });
  try {
    localStorage.setItem(KEPT, JSON.stringify(mine));
  } catch {
    // Private browsing: they last until the page is closed.
  }
};
export const saveTemplate = async (t: Template) =>
  LIVE
    ? groupsService.saveTemplate(t)
    : keep([t, ...state.mine.filter((x) => x.id !== t.id)]);
export const dropTemplate = async (id: string) =>
  LIVE
    ? groupsService.dropTemplate(id)
    : keep(state.mine.filter((t) => t.id !== id));
