/* Everything about what's on sale. Each one asks the backend, or changes the sample in the demo. */
import { api } from "@/services/api/client";
import { newId } from "../lib";
import { tierState } from "../stats";
import { save } from "../store";
import type {
  AccessCode,
  CheckoutQuestion,
  Ev,
  Hold,
  Promo,
  Tier,
  Waiter,
} from "../types";

/** Only what they changed, so somebody else's change to the rest of it stays. */
function changed<T extends object>(was: T, next: Partial<T>) {
  const of = (o: Partial<T>, k: string) => JSON.stringify(o[k as keyof T]);
  return Object.fromEntries(
    Object.entries(next).filter(([k]) => of(was, k) !== of(next, k)),
  );
}

/* ---------- Tickets ---------- */
export type TierForm = Omit<Tier, "id" | "count">;
export const addTicket = (e: Ev, t: TierForm) =>
  save(
    e.id,
    (at) => api.post(`${at}/tickets`, t),
    (x) => ({ tiers: [...x.tiers, { ...t, id: newId() }] }),
  );
export async function editTicket(e: Ev, tier: Tier, to: TierForm) {
  const what = changed(tier, to);
  if (!Object.keys(what).length) return;
  await save(
    e.id,
    (at) => api.patch(`${at}/tickets/${tier.id}`, what),
    (x) => ({
      tiers: x.tiers.map((t) => (t.id === tier.id ? { ...t, ...to } : t)),
    }),
  );
}
export const deleteTicket = (e: Ev, id: string) =>
  save(
    e.id,
    (at) => api.delete(`${at}/tickets/${id}`),
    (x) => ({ tiers: x.tiers.filter((t) => t.id !== id) }),
  );
export const orderTickets = (e: Ev, tiers: Tier[]) =>
  save(
    e.id,
    (at) => api.put(`${at}/tickets/order`, { ids: tiers.map((t) => t.id) }),
    { tiers },
  );
export const pauseAll = (e: Ev, paused: boolean) =>
  save(
    e.id,
    (at) => api.put(`${at}/tickets/paused`, { paused }),
    (x) => ({
      tiers: x.tiers.map((t) =>
        ["ended", "soldout"].includes(tierState(x, t)) ? t : { ...t, paused },
      ),
    }),
  );

/* ---------- Held back ---------- */
export const holdBack = (e: Ev, { tier, count, who }: Omit<Hold, "id">) =>
  save(
    e.id,
    (at) => api.post(`${at}/holds`, { tier, count, who }),
    (x) => ({ holds: [...x.holds, { id: newId(), tier, count, who }] }),
  );
export const release = (e: Ev, id: string) =>
  save(
    e.id,
    (at) => api.delete(`${at}/holds/${id}`),
    (x) => ({ holds: x.holds.filter((h) => h.id !== id) }),
  );

/* ---------- Codes ---------- */
export type PromoForm = Omit<Promo, "id" | "used" | "on">;
export const addPromo = (e: Ev, { perPerson, ...p }: PromoForm) =>
  save(
    e.id,
    (at) =>
      api.post(`${at}/promos`, { ...p, perPerson: perPerson ?? undefined }),
    (x) => ({ promos: [{ ...p, used: 0, on: true }, ...x.promos] }),
  );
export const editPromo = (
  e: Ev,
  p: Promo,
  to: Partial<Pick<Promo, "tiers" | "limit" | "perPerson" | "ends" | "on">>,
) =>
  save(
    e.id,
    (at) => api.patch(`${at}/promos/${p.id}`, to),
    (x) => ({
      promos: x.promos.map((o) => (o.code === p.code ? { ...o, ...to } : o)),
    }),
  );

/** Hidden tickets are only on real events, so there's no sample to change. */
export const addAccessCode = (
  e: Ev,
  c: { code: string; label: string; tiers: string[]; ends: string | null },
) => save(e.id, (at) => api.post(`${at}/access-codes`, c), {});
export const editAccessCode = (e: Ev, id: string, to: Partial<AccessCode>) =>
  save(e.id, (at) => api.patch(`${at}/access-codes/${id}`, to), {});
export const deleteAccessCode = (e: Ev, id: string) =>
  save(e.id, (at) => api.delete(`${at}/access-codes/${id}`), {});

/* ---------- At checkout ---------- */
export const setCheckout = (
  e: Ev,
  to: { questions?: CheckoutQuestion[]; refundUntil?: string | null },
) => save(e.id, (at) => api.patch(at, to), to);

/* ---------- Waiting list ---------- */
export const openWaiting = (e: Ev, waitOn: boolean) =>
  save(e.id, (at) => api.patch(at, { waitOn }), { waitOn });
/** Keeps tickets for them until the offer ends. `tier` can be another ticket than the one they asked for. */
export function offerTo(e: Ev, w: Waiter, tier: Tier) {
  const swapped = tier.id === w.tier ? undefined : tier.id;
  return save(
    e.id,
    (at) => api.post(`${at}/waiting/${w.id}/offer`, { tier: swapped }),
    (x) => ({
      waiting: x.waiting.map((o) =>
        o.id === w.id ? { ...o, state: "offered" as const, offer: swapped } : o,
      ),
    }),
    ["waiting"],
  );
}
export const takeBackOffer = (e: Ev, id: string) =>
  save(
    e.id,
    (at) => api.delete(`${at}/waiting/${id}/offer`),
    (x) => ({
      waiting: x.waiting.map((w) =>
        w.id === id ? { ...w, state: "waiting" as const, offer: undefined } : w,
      ),
    }),
    ["waiting"],
  );
