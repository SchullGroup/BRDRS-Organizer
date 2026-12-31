/* The shop. Each one asks the backend, or changes the sample in the demo. */
import { api } from "@/services/api/client";
import { hosted } from "../live/pictures";
import { soon } from "../live/soon";
import { changed } from "../parts/merge";
import { save } from "../store";
import type { Ev, MerchItem, MerchSale } from "../types";

/** `was` is null for a new one. */
export const saveItem = (e: Ev, was: MerchItem | null, to: MerchItem) =>
  save(
    e.id,
    async (at) => {
      const now = { ...to, photo: await hosted(to.photo ?? "") };
      if (!was) return api.post(`${at}/merch`, now);
      const what = changed(now, { ...was, photo: was.photo ?? "" });
      if (Object.keys(what).length)
        await api.patch(`${at}/merch/${was.id}`, what);
    },
    (x) => ({
      merch: was
        ? x.merch.map((o) => (o.id === was.id ? to : o))
        : [...x.merch, to],
    }),
  );
export const deleteItem = (e: Ev, id: string) =>
  save(
    e.id,
    (at) => api.delete(`${at}/merch/${id}`),
    (x) => ({ merch: x.merch.filter((o) => o.id !== id) }),
  );

/** Handed over, or taken back. Everything on one reservation goes together, because it's paid for together. */
export const handOver = (e: Ev, sale: MerchSale, collected: boolean) => {
  const mark = (all?: MerchSale[]) =>
    all?.map((s) =>
      s.id === sale.id || (s.paid === false && s.ref === sale.ref)
        ? { ...s, collected }
        : s,
    );
  return soon(
    e.id,
    `sale ${sale.id}`,
    (at) => api.put(`${at}/merch/sales/${sale.id}`, { collected }),
    (x) => ({
      bought: mark(x.bought),
      merch: x.merch.map((m) => ({ ...m, sales: mark(m.sales) })),
    }),
    { wait: 0, lists: ["bought"] },
  );
};
