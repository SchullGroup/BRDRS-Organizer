/** The currencies BRDRS-BACKEND takes. */
export const CURRENCIES = ["NGN", "USD", "GBP", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export type TripStatus =
  "draft" | "collecting" | "locked" | "settled" | "cancelled";
export type MemberRole = "organizer" | "co-organizer" | "member" | "invitee";
/** Roles that manage a trip; only they can use this app for it. */
export type ManagerRole = Extract<MemberRole, "organizer" | "co-organizer">;
/** Roles an organizer can give someone; there is one organizer. */
export type AssignableRole = Extract<MemberRole, "co-organizer" | "member">;
export type Rsvp = "going" | "maybe" | "pending" | "declined";

export interface Member {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  /** Currency the member pays in, when it isn't the trip's. */
  payCurrency?: Currency;
  role: MemberRole;
  rsvp: Rsvp;
  /** Paid into the group wallet so far, in the trip's currency. */
  paid: number;
  /** Excused from paying a share. */
  exempt?: boolean;
  /** What this member pays, when it isn't the trip's budgetPerPerson. */
  share?: number;
  lastActiveAt: string | null;
  /** They've joined with a BRDRS account, so they can be notified. */
  hasAccount: boolean;
  isYou?: boolean;
}

export interface JoinRequest {
  id: string;
  name: string;
  /** What they wrote when they asked to join. */
  message?: string;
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
  /** For the standard share; other shares pay it scaled to their size. */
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

/** What every view of a trip has, from list cards to full pages. */
export interface TripBasics {
  id: string;
  name: string;
  destination: string;
  /** ISO dates, YYYY-MM-DD. */
  startDate: string | null;
  endDate: string | null;
  status: TripStatus;
  coverImageUrl?: string;
  /** What the trip's amounts are in. */
  currency: Currency;
}

/** A trip in the list, with totals instead of its members. */
export interface TripSummary extends TripBasics {
  memberCount: number;
  going: number;
  collected: number;
  target: number;
}

/** Totals across every trip you organize. */
export interface TripsStats {
  upcomingTrips: number;
  nextTripInDays: number | null;
  travelersInvited: number;
  travelersInvitedThisWeek: number;
  joinRequests: number;
}

/**
 * A whole trip. Except for `settlement`, the parts in TripLocalPart aren't
 * read from BRDRS-BACKEND yet: they start empty and last until the page
 * reloads.
 */
export interface Trip extends TripBasics {
  /** Your role on it. */
  myRole: ManagerRole;
  rsvpDeadline: string | null;
  note: string;
  /** 0 when there's no budget yet. */
  budgetPerPerson: number;
  maxGroupSize: number | null;
  /** Places on the trip, besides its destination. */
  cities: string[];
  /** Bookings above this need the organizer's approval; null if not set. */
  approvalThreshold: number | null;
  currencies: Currency[];
  approveJoinRequests: boolean;
  coOrganizersEditMoney: boolean;
  trustedContacts: boolean;
  inviteCode: string;
  inviteOpens: number;
  members: Member[];
  joinRequests: JoinRequest[];
  /** When the trip was closed out, if it has been. */
  settledAt: string | null;
  paymentSchedule: Installment[];
  /** Null until the organizer sets up the group wallet. */
  wallet: WalletSettings | null;
  /** What's in the group wallet now. */
  walletBalance: number;
  /** Spent from the wallet, on bookings and on splits. */
  walletSpent: number;
  /** How many bookings the wallet has paid for. */
  walletBookings: number;
  /** Paid back out to members when the trip closed. */
  walletRefunded: number;
  /** Support has stopped money going in or out while they look into it. */
  walletFrozen: boolean;
  plans: Plan[];
  polls: Poll[];
  /** Newest first. */
  splits: Split[];
  ledger: LedgerSettings;
  /** One for each member. */
  balances: MemberBalance[];
  /** Oldest first. */
  messages: ChatMessage[];
  pinnedMessageId: string | null;
  /** The organizer turned off chat notifications for themselves. */
  chatMuted: boolean;
  /** Oldest first. */
  rooms: Room[];
  /** Each person pays their own room's cost instead of an even share. */
  roomSplit: boolean;
  /** Newest first. */
  documents: TripDocument[];
  docSettings: DocSettings;
  /** Who has uploaded each required document. */
  requirements: Requirement[];
  /** Who was asked to upload which required document. */
  docRequests: DocRequest[];
  checklist: ChecklistItem[];
  /** Null until the settlement page has loaded it. */
  settlement: Settlement | null;
  activity: ActivityItem[];
}

/** The parts of a trip about its group wallet, splits and balances. */
export type TripMoneyPart = Pick<
  Trip,
  | "paymentSchedule"
  | "wallet"
  | "walletBalance"
  | "walletSpent"
  | "walletBookings"
  | "walletRefunded"
  | "splits"
  | "ledger"
  | "balances"
>;

/** The parts of a trip that also load, and change, on their own. */
export interface TripLogisticsParts {
  rooms: Pick<Trip, "rooms" | "roomSplit">;
  documents: Pick<Trip, "documents" | "docSettings" | "requirements">;
  checklist: Pick<Trip, "checklist">;
}

export type TripLogisticsPart = TripLogisticsParts["rooms"] &
  TripLogisticsParts["documents"] &
  TripLogisticsParts["checklist"];

export type TripLocalPart = Pick<
  Trip,
  | "plans"
  | "polls"
  | "messages"
  | "pinnedMessageId"
  | "chatMuted"
  | "docRequests"
  | "settlement"
  | "activity"
>;

export type TripRemotePart = Omit<Trip, keyof TripLocalPart>;

/**
 * "same": everyone pays budgetPerPerson. "custom": each member pays their
 * own `share`, on the same schedule scaled to it.
 */
export type ContributionMode = "same" | "custom";

export interface WalletSettings {
  mode: ContributionMode;
  /** The most a co-organizer can spend from it at once; null for no limit. */
  coOrganizerSpendLimit: number | null;
}

export type SplitMethod = "even" | "custom" | "by-room";

export interface SplitShare {
  id: string;
  memberId: string;
  /** This member's part of the split. */
  amount: number;
  /** Paid back to whoever paid, or covered by the wallet. */
  settled: boolean;
}

export interface Split {
  id: string;
  title: string;
  amount: number;
  /** The member who paid. Absent when the wallet paid, or they've left. */
  paidBy?: string;
  /** Paid out of the group wallet rather than someone's own pocket. */
  fromWallet: boolean;
  method: SplitMethod;
  shares: SplitShare[];
  createdAt: string;
}

/** Where a member stands across the wallet and splits. */
export interface MemberBalance {
  memberId: string;
  /** Paid into the wallet. */
  paidIn: number;
  /** What they pay into the wallet in all. */
  share: number;
  /** Their parts of splits other people paid for, not paid back yet. */
  splitOwed: number;
  /** Other people's parts of splits they paid for, not paid back yet. */
  owedToThem: number;
  /** Below zero when they owe. */
  balance: number;
  nextDue: NextDue;
}

export type NextDue =
  | { status: "paid-up" }
  /** `date` is the earliest unpaid installment's, if the schedule has one. */
  | { status: "due" | "overdue"; amount: number; date?: string };

/* ---------- Rooms ---------- */

export interface Room {
  id: string;
  name: string;
  /** Like "Deluxe Twin"; empty when there isn't one. */
  type: string;
  /** For the whole room, in the trip's currency. */
  pricePerNight: number;
  /** How many people it sleeps. */
  beds: number;
  bookingRef?: string;
  occupantIds: string[];
}

/* ---------- Documents & checklist ---------- */

export type DocVisibility = "everyone" | "organizers";
export type FileType = "pdf" | "img" | "doc";

export interface TripDocument {
  id: string;
  name: string;
  fileType: FileType;
  /** Any link a member chose to send: open it with fileLink. */
  url: string;
  /** The backend's code for what it is, like "PASSPORT". */
  docType: string;
  /** The name of who uploaded it; null if they've left. */
  uploadedBy: string | null;
  /** The day it was added, YYYY-MM-DD. */
  addedAt: string;
  visibleTo: DocVisibility;
  /** A member reported it, and that hasn't been reviewed yet. */
  reported: boolean;
}

export interface DocSettings {
  /** Members can upload their own passports and tickets. */
  membersCanUpload: boolean;
  /** Who sees a new upload unless an organizer picks otherwise. */
  defaultVisibility: DocVisibility;
  /** Types of document every member must upload, like "PASSPORT". */
  required: string[];
}

/** Who has uploaded a required document, of everyone who hasn't declined. */
export interface Requirement {
  docType: string;
  /** Member ids. */
  uploaded: string[];
  missing: string[];
}

export interface DocRequest {
  docType: string;
  memberId: string;
  at: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  /** Who's bringing it; without one, anyone can tick it off. */
  assigneeId?: string;
  done: boolean;
}

/** A list from BRDRS that can be added to a trip's checklist. */
export interface ChecklistTemplate {
  id: string;
  title: string;
  description?: string;
  /** How many items it has. */
  items: number;
}

/* ---------- Settlement ---------- */

export type LeftoverChoice = "refund" | "keep";

export interface Debt {
  /** Names: the backend doesn't say which members they are. */
  from: string;
  to: string;
  amount: number;
  /** Splits between the two of them, or the rest of their wallet share. */
  reason: "splits" | "share";
}

/** The backend's figures for closing a trip. */
export interface Settlement {
  /** The trip has ended, by the backend's clock, or is already closed. */
  ready: boolean;
  bookings: { count: number; spent: number };
  /** Payments out of the wallet, and how many have a receipt. */
  receipts: { attached: number; total: number };
  debts: Debt[];
  leftover: {
    /** What's still in the wallet. */
    amount: number;
    /** What each person who paid in gets back. */
    perMember: number;
    recipients: number;
    /** What happened to it; null until the trip is closed. */
    choice: LeftoverChoice | null;
  };
  totals: {
    spent: number;
    perPerson: number;
    /** Other currencies people paid in. */
    abroad: Currency[];
  };
}

export interface LedgerSettings {
  defaultMethod: SplitMethod;
  /** How long people have to pay back a split. */
  payBackHours: number;
  /** Organizers can nudge people who owe. */
  allowNudges: boolean;
  /** Pay back from the BRDRS Wallet; otherwise the payer confirms it. */
  instantSettle: boolean;
}

export type AnnouncementAudience = "everyone" | "going" | "unpaid";

export type ChatAttachment =
  | { kind: "file"; name: string; sizeKb: number }
  | { kind: "location"; name: string; address: string };

export interface ChatMessage {
  id: string;
  /** Member who sent it; system notices have none. */
  authorId?: string;
  text: string;
  at: string;
  /** A split request shared in the chat. */
  splitId?: string;
  attachment?: ChatAttachment;
  /** Set on announcements: who they went to. */
  announcement?: AnnouncementAudience;
  /** Members who have read it, for your own messages. */
  seenBy?: number;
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
