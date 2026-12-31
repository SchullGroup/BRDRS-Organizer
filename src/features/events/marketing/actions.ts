/* Everything the Marketing page can change. */
import { eventPath } from "@/config/navigation";
import { api } from "@/services/api/client";
import { newId } from "../lib";
import { lend } from "../parts/lend";
import { save } from "../store";
import type { Ev } from "../types";
import { marketing, newCode } from "./sums";
import type { Marketing, Payment, Seller, TrackLink } from "./types";

const change = (
  e: Ev,
  ask: (at: string) => Promise<unknown>,
  sample: (m: Marketing) => Partial<Marketing>,
) =>
  save(
    e.id,
    (at) => ask(`${at}/marketing`),
    (x) => ({ marketing: { ...marketing(x), ...sample(marketing(x)) } }),
    ["marketing"],
  );
/** A copy of `all` with one row changed. */
const swap = <T extends { id: string }>(
  all: T[],
  id: string,
  to: (row: T) => Partial<T>,
) => all.map((x) => (x.id === id ? { ...x, ...to(x) } : x));

/* ---------- Links ---------- */
export async function addLink(e: Ev, name: string, where: string) {
  let id = newId();
  await change(
    e,
    async (at) => {
      ({ id } = await api.post<TrackLink>(`${at}/links`, { name, where }));
    },
    (m) => ({
      links: [
        ...m.links,
        { id, name, where, code: newCode(m, name), visits: 0, on: true },
      ],
    }),
  );
  return id;
}
export const setLink = (e: Ev, id: string, on: boolean) =>
  change(
    e,
    (at) => api.patch(`${at}/links/${id}`, { on }),
    (m) => ({ links: swap(m.links, id, () => ({ on })) }),
  );
export const dropLink = (e: Ev, id: string) =>
  change(
    e,
    (at) => api.delete(`${at}/links/${id}`),
    (m) => ({ links: m.links.filter((l) => l.id !== id) }),
  );
/** For Undo. A link nobody has used comes back as it was. */
export async function putBack(e: Ev, l: TrackLink) {
  const id = await addLink(e, l.name, l.where);
  if (!l.on) await setLink(e, id, false);
}

/* ---------- People who sell ---------- */
async function changeSellers(
  e: Ev,
  ask: (at: string) => Promise<unknown>,
  sample: (all: Seller[], m: Marketing) => Seller[],
) {
  await change(
    e,
    (at) => ask(`${at}/sellers`),
    (m) => ({ sellers: sample(m.sellers, m) }),
  );
  lend(e.id);
}
/** The sample's own address. A real one comes from the backend, once. */
export const sampleInvite = (e: Ev, id: string) =>
  location.origin + eventPath(e.id, `sell?for=${id}`);

export async function addSeller(
  e: Ev,
  who: Pick<Seller, "name" | "kind" | "pay">,
) {
  let made = { id: newId(), invite: "" };
  await changeSellers(
    e,
    async (at) => {
      made = await api.post<typeof made>(at, who);
    },
    (all, m) => [
      ...all,
      {
        ...who,
        id: made.id,
        code: newCode(m, who.name.split(/\s+/)[0]),
        visits: 0,
        state: "invited",
        paid: [],
      },
    ],
  );
  return made;
}
export const setSeller = (
  e: Ev,
  id: string,
  to: Partial<Pick<Seller, "pay" | "state">>,
) =>
  changeSellers(
    e,
    (at) => api.patch(`${at}/${id}`, to),
    (all) => swap<Seller>(all, id, () => to),
  );
/** A new address for somebody's invite or page. The one they had stops working. */
export async function inviteAgain(e: Ev, id: string) {
  let invite = "";
  await changeSellers(
    e,
    async (at) => {
      ({ invite } = await api.post<{ invite: string }>(`${at}/${id}/again`));
    },
    (all) => all,
  );
  return invite;
}

/** A note of money the organiser paid somebody themselves. `key` stops a second press making a second note. */
export async function addPayment(
  e: Ev,
  seller: string,
  paid: Omit<Payment, "id">,
  key: string,
) {
  let id = newId();
  await changeSellers(
    e,
    async (at) => {
      ({ id } = await api.post<{ id: string }>(`${at}/${seller}/payments`, {
        ...paid,
        idempotencyKey: key,
      }));
    },
    (all) => swap(all, seller, (s) => ({ paid: [...s.paid, { id, ...paid }] })),
  );
  return id;
}
export const dropPayment = (e: Ev, seller: string, id: string) =>
  changeSellers(
    e,
    (at) => api.delete(`${at}/${seller}/payments/${id}`),
    (all) =>
      swap(all, seller, (s) => ({ paid: s.paid.filter((p) => p.id !== id) })),
  );

/* ---------- Ads ---------- */
export const setAds = (e: Ev, ads: Marketing["ads"]) =>
  change(
    e,
    (at) => api.put(`${at}/ads`, ads),
    () => ({ ads }),
  );
