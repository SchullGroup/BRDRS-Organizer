/* Sample trips, shared by every page so an action on one shows on the others.
   TODO(backend): each function here becomes a call to the group trips API. */
import { useSyncExternalStore } from "react";
import { useSearchParams } from "react-router-dom";
import { inState, isShow, TEMPLATES, TRIPS, type Show } from "./data";
import { today } from "./lib";
import type { GroupTrip, Person, Template } from "./types";

interface State {
  trips: Record<string, GroupTrip>;
  mine: Template[];
}
let state: State = { trips: {}, mine: [] };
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
export const findTrip = (id: string) => read(id);
export const pastTrips = () => TRIPS.filter((t) => t.status === "finished");

/** The trip in the address, in the state asked for with ?show=. `key` is what the actions below take. */
export function useGroupTrip(id = "") {
  const [q] = useSearchParams(),
    show = q.get("show"),
    key = isShow(show) ? `${id}~${show}` : id;
  return {
    trip: use(() => read(key)),
    key,
    show,
    /** Keeps the state when moving between this trip's pages. */ keep: isShow(
      show,
    )
      ? `?show=${show}`
      : "",
  };
}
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

export const useTemplates = () => {
  const mine = use((s) => s.mine);
  return { mine, all: [...mine, ...TEMPLATES] };
};
export const saveTemplate = (t: Template) =>
  set({ mine: [t, ...state.mine.filter((x) => x.id !== t.id)] });
export const dropTemplate = (id: string) => {
  const gone = state.mine.find((t) => t.id === id);
  set({ mine: state.mine.filter((t) => t.id !== id) });
  return gone;
};
