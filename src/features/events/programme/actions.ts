/* What's on, vendors and the map. Each one asks the backend, or changes the sample in the demo. */
import { LIVE } from "@/config/env";
import { toast } from "@/kit/toast";
import { api } from "@/services/api/client";
import { newId } from "../lib";
import { hosted } from "../live/pictures";
import { tap } from "../live/saving";
import { soon } from "../live/soon";
import { changed } from "../parts/merge";
import { save } from "../store";
import type { Ev, MapPlace, Person, Session, Stand } from "../types";

/** `was` is null for a new one. Only what they changed is sent, so somebody else's change to the rest of it stays. */
type To<T> = { was: T | null; to: T };
const swap = <T extends { id: string }>(all: T[], was: T | null, to: T) =>
  was ? all.map((o) => (o.id === was.id ? to : o)) : [...all, to];

/* ---------- Rooms ---------- */
export const setRooms = (e: Ev, rooms: string[]) =>
  save(e.id, (at) => api.patch(at, { rooms }), { rooms });
export const renameRoom = (e: Ev, from: string, to: string) =>
  save(
    e.id,
    (at) => api.put(`${at}/rooms/rename`, { from, to }),
    (x) => ({
      rooms: x.rooms.map((r) => (r === from ? to : r)),
      sessions: x.sessions.map((s) =>
        s.room === from ? { ...s, room: to } : s,
      ),
    }),
  );

/* ---------- Sessions ---------- */
export const saveSession = (e: Ev, { was, to }: To<Session>) =>
  save(
    e.id,
    (at) =>
      was
        ? api.patch(`${at}/parts/sessions/${was.id}`, changed(to, was))
        : api.post(`${at}/parts/sessions`, to),
    (x) => ({
      sessions: swap(x.sessions, was, { ...to, id: was?.id ?? newId() }),
    }),
  );
export const deleteSession = (e: Ev, id: string) =>
  save(
    e.id,
    (at) => api.delete(`${at}/parts/sessions/${id}`),
    (x) => ({ sessions: x.sessions.filter((s) => s.id !== id) }),
  );

/* ---------- Line-up and vendors ---------- */
/** An invite by email, or a reminder to pay for a stand. */
export const askAgain = (
  e: Ev,
  part: "lineup" | "stands",
  id: string,
  to: string,
  said: string,
) =>
  tap(async () => {
    const { sent } = LIVE
      ? await api.post<{ sent: boolean }>(
          `/organiser/events/${e.id}/parts/${part}/${id}/invite`,
        )
      : { sent: true };
    toast(sent ? said : `We couldn’t email ${to}. Check the address`);
  });

/** Someone new who's `invited` is sent their invite by the backend. A new address on an old invite is sent it here. */
export const savePerson = (e: Ev, { was, to }: To<Person>) =>
  save(
    e.id,
    async (at) => {
      const now = {
        ...to,
        img: await hosted(to.img ?? ""),
        about: to.about.trim(),
      };
      if (!was) return api.post(`${at}/parts/lineup`, now);
      const what = changed(now, { ...was, img: was.img ?? "" });
      await api.patch(`${at}/parts/lineup/${was.id}`, {
        ...what,
        // The big picture was cut from the photo they had before.
        ...("img" in what && { wide: "", focus: "" }),
      });
      if (what.email && was.state === "invited" && now.state === "invited")
        await api.post(`${at}/parts/lineup/${was.id}/invite`);
    },
    (x) => ({ people: swap(x.people, was, to) }),
  );
export const orderPeople = (e: Ev, people: Person[]) =>
  soon(
    e.id,
    "line-up order",
    (at) =>
      api.put(`${at}/parts/lineup/order`, { ids: people.map((p) => p.id) }),
    { people },
  );
export const deletePerson = (e: Ev, id: string) =>
  save(
    e.id,
    (at) => api.delete(`${at}/parts/lineup/${id}`),
    (x) => ({
      people: x.people.filter((p) => p.id !== id),
      sessions: x.sessions.map((s) => ({
        ...s,
        people: s.people.filter((p) => p !== id),
      })),
    }),
  );

export const saveStand = (e: Ev, { was, to }: To<Stand>) =>
  save(
    e.id,
    async (at) => {
      if (!was) return api.post(`${at}/parts/stands`, to);
      const what = changed(to, was);
      await api.patch(`${at}/parts/stands/${was.id}`, what);
      if (what.contact && was.state === "invited" && to.state === "invited")
        await api.post(`${at}/parts/stands/${was.id}/invite`);
    },
    (x) => ({ stands: swap(x.stands, was, to) }),
  );
export const deleteStand = (e: Ev, id: string) =>
  save(
    e.id,
    (at) => api.delete(`${at}/parts/stands/${id}`),
    (x) => ({ stands: x.stands.filter((s) => s.id !== id) }),
  );
export interface Visitors {
  visitors: number;
  /** Only the ones who said the stand could have their name and email. */
  shared: { name: string; email: string; at: string }[];
}
export const visitorsOf = (e: Ev, id: string) =>
  api.get<Visitors>(`/organiser/events/${e.id}/stands/${id}/visitors`);

/* ---------- The map ---------- */
/** Room for 16 letters inside a shape on the live map, so a long name loses its last words there. */
const shortOf = (name: string) =>
  name.length > 16 ? name.slice(0, 17).replace(/\s*\S*$/, "") : name;

export async function addPlace(e: Ev, p: Omit<MapPlace, "id">) {
  let id = newId();
  await save(
    e.id,
    async (at) => {
      const made = await api.post<{ id: string }>(`${at}/parts/places`, {
        ...p,
        short: shortOf(p.name),
      });
      id = made.id;
    },
    (x) => ({ places: [...x.places, { ...p, id }] }),
  );
  return id;
}
/** While it's being dragged, sized or typed. */
export const changePlace = (
  e: Ev,
  was: MapPlace,
  change: Partial<MapPlace>,
) => {
  const { id, ...to } = {
    ...was,
    ...change,
    ...(change.name && { short: shortOf(change.name) }),
  };
  return soon(
    e.id,
    `place ${id}`,
    (at) => api.patch(`${at}/parts/places/${id}`, to),
    (x) => ({
      places: x.places.map((p) => (p.id === id ? { ...p, ...to } : p)),
    }),
    { wait: 500 },
  );
};
export const deletePlace = (e: Ev, id: string) =>
  soon(
    e.id,
    `place ${id}`,
    (at) => api.delete(`${at}/parts/places/${id}`),
    (x) => ({ places: x.places.filter((p) => p.id !== id) }),
    { wait: 0 },
  );
/** It comes back as a new place, so vendors who were on it are put back too. */
export async function restorePlace(e: Ev, { id: old, ...p }: MapPlace) {
  const id = await addPlace(e, p);
  if (LIVE)
    for (const s of e.stands.filter((s) => s.place === old))
      await save(
        e.id,
        (at) => api.patch(`${at}/parts/stands/${s.id}`, { place: id }),
        {},
      );
}
export const drawPlan = (e: Ev, change: Partial<Ev["plan"]>) => {
  const plan = { ...e.plan, ...change };
  return soon(
    e.id,
    "plan",
    async (at) =>
      api.patch(at, {
        plan: {
          ...plan,
          own: plan.own && { ...plan.own, src: await hosted(plan.own.src) },
        },
      }),
    { plan },
    { wait: 500 },
  );
};
