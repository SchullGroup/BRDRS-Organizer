/* The money side of an event: messages about sales, where it's paid, and starting the next one. */
import type { Currency } from "@/types/trip";
import { api } from "@/services/api/client";
import { save } from "../store";
import type { Ev } from "../types";

export const setTell = (e: Ev, tell: Partial<Ev["tell"]>) => {
  const next = { ...e.tell, ...tell };
  return save(e.id, (at) => api.patch(at, { tell: next }), { tell: next });
};

/** What they typed. The whole number goes once and is never kept or shown again. */
export type PayDetails =
  | {
      method: "BANK";
      bankName: string;
      bankCode?: string;
      accountHolder: string;
      accountNumber: string;
    }
  | {
      method: "MOBILE_MONEY";
      mobileProvider: string;
      walletPhone: string;
      accountHolder: string;
    };
/** Six numbers to the owner's own email. Being signed in isn't enough to change where the money goes. */
export const sendPayCode = (e: Ev) =>
  api.post(`/organiser/companies/${e.companyId}/payout-accounts/code`, {});
/** Where the company is paid in this event's currency. Only its owner may. Says whose name the account is in. */
export async function setPayTo(e: Ev, details: PayDetails, code: string) {
  let holder = "";
  await save(
    e.id,
    async () => {
      const { accounts } = await api.put<{
        accounts: { currency: Currency; accountHolder: string }[];
      }>(`/organiser/companies/${e.companyId}/payout-accounts/${e.currency}`, {
        ...details,
        code,
      });
      holder =
        accounts.find((a) => a.currency === e.currency)?.accountHolder ?? "";
    },
    {},
    ["payouts"],
  );
  return holder;
}
