/* Everything the Costumes page can change. It all belongs to the band, so it's saved with the band and not the event. */
import { api } from "@/services/api/client";
import { bandAt } from "../live/load";
import { hosted } from "../live/pictures";
import { save, type Change } from "../store";
import type { BandRules, Ev, MasSection, Masquerader } from "../types";

/** Until a band says otherwise. */
export const RULES: BandRules = {
  sizes: ["XS", "S", "M", "L", "XL", "2XL"],
  sizesBy: null,
  depositBack: false,
};

const change = (e: Ev, ask: (at: string) => Promise<unknown>, sample: Change) =>
  save(e.id, () => ask(bandAt(e.masBand!)), sample, ["costumes"]);

/** A section and every costume in it, together. `had` is how it was, when it isn't new. */
export const saveSection = (e: Ev, s: MasSection, had: MasSection | null) =>
  change(
    e,
    async (at) => {
      const old = new Set(had?.tiers.map((t) => t.id));
      const { sizes } = e.band ?? RULES;
      const body = {
        name: s.name.trim(),
        description: s.about.trim(),
        imageUrl: await hosted(s.img),
        open: s.open,
        costumes: s.tiers.map((t) => ({
          ...(old.has(t.id) && { id: t.id }),
          name: t.name.trim(),
          includes: t.includes
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
          price: t.price,
          deposit: t.deposit || null,
          stock: Object.fromEntries(sizes.map((z) => [z, t.stock[z] ?? 0])),
        })),
      };
      return had
        ? api.put(`${at}/sections/${s.id}/whole`, body)
        : api.post(`${at}/sections/whole`, body);
    },
    (x) => ({
      sections: had
        ? x.sections.map((o) => (o.id === s.id ? s : o))
        : [...x.sections, s],
    }),
  );

const some = (
  all: Masquerader[],
  who: Masquerader[],
  to: Partial<Masquerader>,
) => all.map((m) => (who.some((x) => x.id === m.id) ? { ...m, ...to } : m));

/** The page has already asked about anybody who still owes. */
export const handOver = (e: Ev, m: Masquerader, collected: boolean) =>
  change(
    e,
    (at) =>
      api.post(`${at}/orders/${m.id}/collected`, {
        collected,
        evenThoughOwing: collected,
      }),
    (x) => ({ masquerade: some(x.masquerade, [m], { collected }) }),
  );

/** How many were told. Nobody is told twice in a day. */
export async function remind(e: Ev, who: Masquerader[]) {
  let sent = who.length;
  await change(
    e,
    async (at) => {
      ({ sent } = await api.post<{ sent: number }>(`${at}/remind`, {
        orderIds: who.map((m) => m.id),
      }));
    },
    (x) => ({ masquerade: some(x.masquerade, who, { reminded: "Just now" }) }),
  );
  return sent;
}

/** A real one can't be taken back, because money may have gone back too. */
export const release = (e: Ev, m: Masquerader, released = true) =>
  change(
    e,
    (at) => api.post(`${at}/orders/${m.id}/release`),
    (x) => ({ masquerade: some(x.masquerade, [m], { released }) }),
  );

/** The band's rules are kept together, payment date and all. */
export const saveRules = (
  e: Ev,
  to: Partial<Pick<Ev, "band" | "balanceDue">>,
) =>
  change(
    e,
    (at) => {
      const { band, balanceDue } = { ...e, ...to };
      const { rest, ...rules } = band ?? RULES;
      return api.put(`${at}/rules`, {
        timeZone: e.timezone,
        isOpen: false,
        currency: e.currency,
        ...rest,
        ...rules,
        balanceDue,
      });
    },
    to,
  );
