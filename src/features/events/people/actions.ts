/* Everything about orders and the people on the guest list. */
import { LIVE } from "@/config/env";
import { api } from "@/services/api/client";
import { at } from "../live/load";
import { guestName } from "../stats";
import { makeCode, save } from "../store";
import type { Ev, Guest, OrderItem } from "../types";

export interface Note {
  id: string;
  text: string;
  by: string;
  at: string;
}
/** What only comes when one order is opened. */
export interface OrderMore {
  phone: string | null;
  answers: { question: string; answer: string }[];
  refunds: {
    amount: number;
    reason: string | null;
    state: "sent" | "on its way";
    at: string;
  }[];
  notes: Note[];
}
/** What a refund would send back, worked out by the backend. */
export interface GoesBack {
  refunded: number;
  /** The service fee on these tickets that doesn't go back. */
  fee: number;
}

export const itemName = ({ qty, name, size, colour }: OrderItem) =>
  `${qty} × ${[name, colour, size].filter(Boolean).join(", ")}`;

/* ---------- Addresses, for useGet ---------- */
export const orderAt = (e: Ev, ref: string) => `${at(e.id)}/orders/${ref}`;
export const guestAt = (e: Ev, code: string) => `${at(e.id)}/guests/${code}`;
/** No codes means the whole order, merch too. */
export const goesBackAt = (e: Ev, ref: string, codes?: string[]) =>
  `${orderAt(e, ref)}/refund${codes ? `?tickets=${codes.join(",")}` : ""}`;

/* ---------- One order, or one ticket ---------- */
export const addNote = (where: string, text: string) =>
  api.post(`${where}/notes`, { text });
export async function sendAgain(where: string) {
  if (LIVE) await api.post(`${where}/resend`);
}
export const nameGuest = (e: Ev, code: string, name: string, email: string) =>
  save(
    e.id,
    (at) => api.patch(`${at}/guests/${code}`, { name }),
    (x) => ({
      guests: x.guests.map((g) =>
        g.code === code ? { ...g, name, email } : g,
      ),
    }),
    ["guests"],
  );
/** Theirs under a new code. The old one stops at the same moment. */
export const moveTicket = (
  e: Ev,
  from: Guest,
  to: { name: string; email: string },
) =>
  save(
    e.id,
    (at) => api.post(`${at}/guests/${from.code}/move`, to),
    (x) => ({
      guests: x.guests.map((g) =>
        g.code === from.code
          ? { ...g, ...to, code: makeCode(x), movedFrom: guestName(from) }
          : g,
      ),
    }),
    ["guests"],
  );
/** Emails everyone who bought a ticket that still has no name on it. */
export const askForNames = (e: Ev) =>
  api.post<{ asked: number }>(`${at(e.id)}/guests/ask-names`);
