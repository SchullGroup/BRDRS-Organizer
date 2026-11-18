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
  bookings: { locked: number; total: number };
  members: Member[];
  joinRequests: JoinRequest[];
  readiness: ReadinessItem[];
  paymentSchedule: Installment[];
  /** Open items that aren't derived from members or join requests. */
  actionItems: ActionItem[];
  activity: ActivityItem[];
}
