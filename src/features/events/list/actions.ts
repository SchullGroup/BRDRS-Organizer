import { LIVE } from "@/config/env";
import { api } from "@/services/api/client";
import { blank } from "../blank";
import { at } from "../live/load";
import { hosted } from "../live/pictures";
import { toEv, type RawEvent } from "../live/shape";
import type { Known } from "../parts/check";
import { moneyOf, worldOf, zoneOf } from "../places";
import { addEvent } from "../store";

/** Who puts the events on. Someone can own or manage several. */
export interface Company {
  id: string;
  name: string;
  about: string;
  website: string | null;
  instagram: string | null;
  country: string;
  city: string;
  status: "waiting" | "approved" | "changes" | "declined";
  /** What BRDRS wrote to them about it. */
  note: string | null;
  /** What they are in it. A manager can make events for it, but only its owner answers for it. */
  role?: "owner" | "manager";
}
export const fetchCompanies = () =>
  LIVE ? api.get<Company[]>("/organiser/companies") : Promise.resolve([]);

/** Who a new event belongs to: one they have, or one they're naming now. */
export interface Host {
  id: string;
  name: string;
  country: string;
}
export const NEW = "new";
export const badHost = (h: Host) => ({
  ...(!h.id && { host: "Choose who’s putting it on" }),
  ...(h.id === NEW &&
    !h.name.trim() && { hostName: "Tell people who’s putting it on" }),
  ...(h.id === NEW && !h.country && { hostCountry: "Choose the country" }),
});

/** Saves a new event as a draft, and says which one it is. `missed` is anyone who couldn't be put on the line-up. */
export async function createEvent(v: Known, company?: Company) {
  const name = v.name.trim();
  if (!company)
    return {
      id: addEvent(blank({ ...v, name, rooms: ["Main stage"] })),
      missed: [],
    };
  const { people, ...facts } = v;
  const country = v.country || company.country;
  const made = await api.post<RawEvent>("/organiser/events", {
    ...facts,
    mas: undefined,
    // Nobody has said where yet, so it starts with the company's own side of BRDRS and its money.
    ...(!v.city && {
      at: null,
      ...(zoneOf(country) && {
        world: worldOf(country),
        // Naira is where the form starts. Anything else was chosen.
        ...(v.currency === "NGN" && { currency: moneyOf(country) }),
      }),
    }),
    name,
    country,
    timezone: zoneOf(country),
    cover: await hosted(v.cover),
    companyId: company.id,
  });
  const missed: string[] = [];
  // One at a time, so they stay in the order they were typed.
  for (const { name, role, bill } of people)
    await api
      .post(`${at(made.id)}/parts/lineup`, { name, role, bill })
      .catch(() => missed.push(name));
  return { id: addEvent(toEv(made)), missed };
}

/** The page, words, venue, map and tickets, in a new draft. Dates, people and orders start fresh. */
export const copyEvent = async (id: string, name?: string) =>
  addEvent(toEv(await api.post<RawEvent>(`${at(id)}/copy`, { name })));
