export const CURRENCIES = ["NGN", "GHS", "GBP", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export type TripStatus = "draft" | "collecting" | "settled";
export type MemberRole = "organizer" | "co-organizer" | "member" | "invitee";
export type Rsvp = "going" | "maybe" | "pending" | "declined";

export interface Member {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  /** Currency the member pays in, when it isn't naira. */
  payCurrency?: Currency;
  role: MemberRole;
  rsvp: Rsvp;
  /** Naira paid into the group wallet so far. */
  paid: number;
  /** Excused from paying a share. */
  exempt?: boolean;
  remindersSent: number;
  /** Payment reminders repeat until they've paid. */
  autoRemind?: boolean;
  invitedAt: string;
  lastActiveAt: string | null;
  isYou?: boolean;
}

export interface JoinRequest {
  id: string;
  name: string;
  /** How they found the trip, e.g. "Friend of Yusuf". */
  source: string;
  requestedAt: string;
}

export interface ReadinessItem {
  id: string;
  label: string;
  detail: string;
  state: "done" | "attention" | "blocked";
}

export interface Installment {
  id: string;
  /** ISO date, YYYY-MM-DD. */
  dueDate: string;
  label: string;
  /** Naira per person. */
  amount: number;
}

export interface ActionItem {
  id: string;
  title: string;
  detail: string;
  tone: "warning" | "danger" | "info";
  /** Path relative to the trip, e.g. "itinerary". */
  to: string;
}

export interface ActivityItem {
  id: string;
  actor: string;
  text: string;
  at: string;
}

export interface Trip {
  id: string;
  name: string;
  destination: string;
  /** ISO dates, YYYY-MM-DD. Drafts may not have them yet. */
  startDate: string | null;
  endDate: string | null;
  rsvpDeadline: string | null;
  status: TripStatus;
  coverImageUrl?: string;
  note: string;
  budgetPerPerson: number;
  maxGroupSize: number;
  /** Bookings above this naira amount need the organizer's approval. */
  approvalThreshold: number;
  currencies: Currency[];
  approveJoinRequests: boolean;
  coOrganizersEditMoney: boolean;
  trustedContacts: boolean;
  inviteCode: string;
  inviteOpens: number;
  members: Member[];
  joinRequests: JoinRequest[];
  readiness: ReadinessItem[];
  paymentSchedule: Installment[];
  /** Naira in the group wallet not yet spent on locked bookings. */
  walletBalance: number;
  plans: Plan[];
  polls: Poll[];
  /** Open items that aren't derived from members, polls or join requests. */
  actionItems: ActionItem[];
  activity: ActivityItem[];
}

export type PlanCategory =
  "Experience" | "Food" | "Nightlife" | "Transport" | "Stay";

/**
 * "held": reserved with the supplier but not paid for.
 * "in-poll": waiting on a poll; its price comes from the poll's options.
 */
export type PlanStatus = "locked" | "held" | "in-poll";

export interface Plan {
  id: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  /** 24-hour "HH:MM". */
  time: string;
  title: string;
  category: PlanCategory;
  /** Naira per person; 0 while the plan is in a poll. */
  pricePerPerson: number;
  /** How many members are booked in. */
  going: number;
  bookingRef?: string;
  status: PlanStatus;
  pollId?: string;
  /** Lock automatically once payments clear. */
  autoLock?: boolean;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
  /** Naira per person if this option wins. */
  pricePerPerson?: number;
}

export interface Poll {
  id: string;
  question: string;
  /** Day of the trip the poll is about, if any. */
  date?: string;
  createdBy: string;
  status: "open" | "closed";
  closesOn?: string;
  closedOn?: string;
  options: PollOption[];
  /** Members who have voted. */
  voted: number;
  /** The itinerary plan the winner fills in. */
  planId?: string;
  winnerAdded?: boolean;
}

export type ReminderChannel = "push" | "sms" | "email";
export type ReminderCadence = "once" | "until-paid";
