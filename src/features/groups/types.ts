import type { Currency, Permission } from "@/types/trip";

export interface Due {
  /** YYYY-MM-DD */
  on: string;
  amount: number;
}
export type Can = Permission;
export interface Person {
  id: string;
  name: string;
  contact: string;
  role: "organiser" | "co" | "member";
  you?: boolean;
  /** Excused from paying. */
  exempt?: boolean;
  share: number;
  /** In the group wallet. */
  paid: number;
  /** When each payment is due. Together they make the share. */
  dues: Due[];
  /** They agreed to pay in more pieces than everyone else. */
  onPlan?: boolean;
  /** A bank payment that hasn't landed, or that the bank sent back. */
  bank?: {
    amount: number;
    sent: string;
    state: "waiting" | "returned";
    why?: string;
  };
  history: {
    /** Set while a payment made by hand can still be taken off again. */
    undo?: string;
    on: string;
    amount: number;
    how: string;
  }[];
  /** Paid to the organiser by hand, and not in the group wallet yet. */
  cash?: number;
  /** Parts of their share they don't have to pay. */
  waived?: { on: string; amount: number; why?: string }[];
  reminded?: string;
  /** They can't come any more. */
  out?: { on: string; said?: string };
  refund?: { amount: number; on: string; state: "sent" | "stuck" };
  /** What a co-organiser is allowed to do. */
  can?: Can[];
}
/** One amount going back to one person. A refund can be several: one for each payment it came from. */
export interface Refund {
  id: string;
  person: string;
  name: string;
  amount: number;
  /** `short` waits for money in the wallet; `hand` is cash the organiser gives back themselves. */
  state: "coming" | "hand" | "short" | "stuck" | "sent";
  why?: string;
  on: string;
}
/** Part of someone's share the group no longer has, since they left. */
export interface Gap {
  id: string;
  name: string;
  amount: number;
  /** `asked` is everyone, to pay a part each. `offered` is their place, to somebody new. */
  state: "open" | "asked" | "offered";
  yes: number;
  toAnswer: number;
}
export interface Cost {
  id: string;
  title: string;
  /** For the whole group. */
  amount: number;
  /** Already paid to the business from the group wallet. */
  paid: number;
  /** How much of that comes back if the trip is called off today. */
  back: number;
  note: string;
}
export interface GroupTrip {
  id: string;
  name: string;
  place: string;
  start: string;
  end: string;
  status: "collecting" | "locked" | "finished" | "cancelled";
  currency: Currency;
  img: string;
  people: Person[];
  /** Every refund, newest first. Samples only have the ones on each person. */
  refunds?: Refund[];
  gaps?: Gap[];
  costs: Cost[];
  /** BRDRS service fee, inside what people pay. */
  fee: number;
  /** Everyone is reminded three days before, on the day and three days after. */
  autoRemind: boolean;
  /** The group wallet has no payment dates yet, so nothing can be late. */
  noDates?: boolean;
  /** What everyone pays and when, unless they have their own dates. */
  dates?: Due[];
  /** Co-organisers who haven't answered yet. */
  asked: { id?: string; name?: string; contact: string; can: Can[] }[];
  cancelled?: { on: string; why: string };
  /** What held a place, when the organiser said it isn't returned. */
  keeps?: number;
  /** After the trip: what was sent to everyone. */
  thanks?: { on: string; text: string };
  reviews?: { asked: string; done: string[] };
  returned?: boolean;
  /** Counts towards people's shares, but an organiser is holding it. */
  cash?: number;
  /** The plan and checklist in words, for saving as a template. */
  plan?: { day: string; plans: string[] }[];
  jobs?: string[];
}
export interface Template {
  id: string;
  name: string;
  note: string;
  img: string;
  days: { day: string; plans: string[] }[];
  /** Per person, as a guide. In US dollars unless it says otherwise. */
  each: number;
  currency?: Currency;
  people: string;
  payments: string[];
  jobs: string[];
  mine?: boolean;
}
