import type { Currency } from "@/types/trip";

export interface Due {
  /** YYYY-MM-DD */
  on: string;
  amount: number;
}
export type Can = "invite" | "plan" | "money" | "remind" | "bookings";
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
  history: { on: string; amount: number; how: string }[];
  reminded?: string;
  /** They can't come any more. */
  out?: { on: string; said?: string };
  refund?: { amount: number; on: string; state: "sent" | "stuck" };
  /** What a co-organiser is allowed to do. */
  can?: Can[];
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
  costs: Cost[];
  /** BRDRS service fee, inside what people pay. */
  fee: number;
  /** Everyone is reminded three days before, on the day and three days after. */
  autoRemind: boolean;
  /** The group wallet has no payment dates yet, so nothing can be late. */
  noDates?: boolean;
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
