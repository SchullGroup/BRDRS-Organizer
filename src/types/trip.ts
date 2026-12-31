/**
 * What a trip can be priced in, and what people can pay in: our markets'
 * own money first, then the money people are paid in abroad.
 */
export const CURRENCIES = [
  "NGN",
  "GHS",
  "KES",
  "ZAR",
  "RWF",
  "TTD",
  "JMD",
  "BBD",
  "XCD",
  "USD",
  "GBP",
  "EUR",
  "CAD",
] as const;
export type Currency = (typeof CURRENCIES)[number];

export type TripStatus =
  "draft" | "collecting" | "locked" | "settled" | "cancelled";
export type MemberRole = "organizer" | "co-organizer" | "member" | "invitee";
/** Roles that manage a trip; only they can use this app for it. */
export type ManagerRole = Extract<MemberRole, "organizer" | "co-organizer">;
/** Roles an organizer can give someone; there is one organizer. */
export type AssignableRole = Extract<MemberRole, "co-organizer" | "member">;
/** What a co-organizer can be trusted with. */
export type Permission = "invite" | "plan" | "money" | "remind" | "bookings";
export type Rsvp = "going" | "maybe" | "pending" | "declined";

export interface Member {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  /** Currency the member pays in, when it isn't the trip's. */
  payCurrency?: Currency;
  role: MemberRole;
  /** What a co-organizer may do. */
  can?: Permission[];
  rsvp: Rsvp;
  /** Paid into the group wallet so far, in the trip's currency. */
  paid: number;
  /**
   * Set when what they pay isn't for you to see. It says only how far along
   * they are; `paid` is then 0 and `share` left out.
   */
  standing?: "paid" | "part" | "nothing" | "free";
  /** Excused from paying a share. */
  exempt?: boolean;
  /**
   * Their agreed share, when it isn't the trip's budgetPerPerson. Their room
   * is on top of it.
   */
  share?: number;
  /** Their part of their room's cost, added to what they pay; 0 without one. */
  roomShare: number;
  /** Their own RSVP date, YYYY-MM-DD; null when the trip's deadline applies. */
  rsvpBy: string | null;
  /** The day they were added, YYYY-MM-DD; null when it isn't known. */
  addedAt: string | null;
  /** The last time they did anything on the trip. */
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

export type ReadinessArea =
  | "wallet"
  | "rsvps"
  | "payments"
  | "documents"
  | "rooms"
  | "plans"
  | "requests"
  | "disputes";

/** One area of the trip, and whether it's on track, from the backend. */
export interface ReadinessItem {
  id: ReadinessArea;
  label: string;
  detail: string;
  state: "done" | "attention" | "blocked";
  /** Path relative to the trip, to fix it; null when nothing needs doing. */
  to: string | null;
}

export interface Readiness {
  /** Every area is on track. */
  ready: boolean;
  items: ReadinessItem[];
  /** Just what needs doing, failures first. */
  actions: ReadinessItem[];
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

/** Something that happened on the trip, from the backend's feed. */
export interface ActivityItem {
  id: string;
  /** Like "PAYMENT", "SPLIT" or "MEMBER_ADDED". */
  type: string;
  text: string;
  at: string;
}

/** A payment dispute a member raised. */
export interface Dispute {
  id: string;
  title: string;
  description: string | null;
  amount: number | null;
  status: "open" | "resolved" | "dismissed";
  /** What the organizer said when closing it. */
  resolution: string | null;
  raisedBy: string;
  raisedAt: string;
  resolvedAt: string | null;
}

/** What every view of a trip has, from list cards to full pages. */
export interface TripBasics {
  id: string;
  name: string;
  /** Null on a draft that doesn't have one yet. */
  destination: string | null;
  /** ISO dates, YYYY-MM-DD; null on a draft without them. */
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

/** Money collected across trips in one currency. */
export interface CurrencyTotal {
  currency: Currency;
  collected: number;
  target: number;
  percentOfTarget: number;
}

/** Totals across every trip you organize. */
export interface TripsStats {
  upcomingTrips: number;
  nextTripInDays: number | null;
  travelersInvited: number;
  travelersInvitedThisWeek: number;
  joinRequests: number;
  /** Money is never added across currencies: one total each. */
  byCurrency: CurrencyTotal[];
}

/** The backend's figures for a trip, leaving out people who declined. */
export interface TripFigures {
  collected: number;
  /** Everyone's share except people who declined or are excused. */
  target: number;
  collectedPercent: number;
  /** People who've paid their whole share. */
  fullyPaid: number;
  /** Due by instalment dates that have passed, and not paid. */
  overdueAmount: number;
  overdueMembers: number;
}

/**
 * A whole trip. Except for `settlement`, the parts in TripLocalPart aren't
 * read from BRDRS-BACKEND yet: they start empty and last until the page
 * reloads.
 */
export interface Trip extends TripBasics {
  /** Your role on it. */
  myRole: ManagerRole;
  figures: TripFigures;
  rsvpDeadline: string | null;
  note: string;
  /** 0 when there's no budget yet. */
  budgetPerPerson: number;
  /** What holds a place, before the group wallet is set up with it. */
  deposit: number | null;
  /** The organiser's choice: true when it goes back to someone who pulls out before the rest is due. */
  depositBack?: boolean;
  /** The last day to pay it, while it isn't in the group wallet yet. */
  depositDue?: string | null;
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
  /** What comes before the code. Left out of the samples. */
  inviteBase?: string;
  /** Turned off by hand, in the app. */
  inviteStopped?: boolean;
  inviteOpens: number;
  /** When the invite link stops working. */
  inviteExpiry: InviteExpiry;
  members: Member[];
  joinRequests: JoinRequest[];
  /** When the trip was closed out, if it has been. */
  settledAt: string | null;
  paymentSchedule: Installment[];
  /** Null until the organizer sets up the group wallet. */
  wallet: WalletSettings | null;
  /** What's in the group wallet now. */
  walletBalance: number;
  /** Cash people gave an organizer: it counts, but isn't in the wallet yet. */
  walletCash: number;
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
  /** Plans copied from a solo itinerary, while the copy can be undone. */
  itineraryImport: ItineraryImport | null;
  /** Plans booked through your solo itinerary, for fewer people than are going. */
  soloBookings: { plans: number; forPeople: number };
  /** Newest first. */
  splits: Split[];
  ledger: LedgerSettings;
  /** One for each member. */
  balances: MemberBalance[];
  /** Null until the messages page has loaded it. */
  chat: TripChat | null;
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
  /** Newest first. */
  activity: ActivityItem[];
  readiness: Readiness | null;
  /** Newest first. */
  disputes: Dispute[];
  /** Reminders sent, and document requests; newest first. */
  reminders: SentReminder[];
  /** The wallet's automatic instalment reminders, one per person; newest first. */
  automaticReminders: AutomaticReminder[];
}

/** The parts of a trip about its group wallet, splits and balances. */
export type TripMoneyPart = Pick<
  Trip,
  | "paymentSchedule"
  | "wallet"
  | "walletBalance"
  | "walletCash"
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

/** The itinerary: its plans, and the polls deciding some of them. */
export type TripItineraryPart = Pick<
  Trip,
  "plans" | "polls" | "itineraryImport" | "soloBookings"
>;

/** What the overview shows besides the trip itself. */
export type TripOverviewPart = Pick<
  Trip,
  | "activity"
  | "readiness"
  | "disputes"
  | "reminders"
  | "automaticReminders"
  | "docRequests"
>;

export type TripLocalPart = Pick<Trip, "chat" | "settlement">;

export type TripRemotePart = Omit<Trip, keyof TripLocalPart>;

/** A reminder or document request someone sent. */
export interface SentReminder {
  id: string;
  kind: "payment" | "rsvp" | "documents";
  message: string;
  channels: ReminderChannel[];
  memberIds: string[];
  /** Who it went to; name is null for anyone since removed from the trip. */
  recipients: { memberId: string; name: string | null }[];
  /** For document requests: what was asked for. */
  docTypes: string[];
  /** Sends again this often; null when it went once. */
  repeatEveryDays: number | null;
  /** The last day it repeats, YYYY-MM-DD; a document request's upload-by. */
  stopOn: string | null;
  /**
   * It stopped repeating: everyone answered, paid or uploaded, the stop date
   * passed, or the trip closed.
   */
  stopped: boolean;
  lastSentAt: string | null;
  sentAt: string;
}

/**
 * When an automatic instalment reminder went: 3 days before the due date,
 * on it, or every 3 days after it until it's paid.
 */
export type AutomaticReminderSlot =
  { when: "before" } | { when: "due" } | { when: "overdue"; days: number };

/** One automatic instalment reminder, sent to one person by push and email. */
export interface AutomaticReminder {
  memberId: string;
  /** Null for anyone since removed from the trip. */
  name: string | null;
  /** The instalment's name; null if it has since been removed. */
  instalment: string | null;
  slot: AutomaticReminderSlot;
  sentAt: string;
}

/**
 * "same": everyone pays budgetPerPerson. "custom": each member pays their
 * own `share`, on the same schedule scaled to it.
 */
export type ContributionMode = "same" | "custom";

export interface WalletSettings {
  mode: ContributionMode;
  /** The most a co-organizer can spend from it at once; null for no limit. */
  coOrganizerSpendLimit: number | null;
  /** Members who opt in, in the BRDRS app, are charged on due dates. */
  autoCharge: boolean;
  /** Nobody is charged until it's resumed; who opted in stays. */
  autoChargePaused: boolean;
  /** Reminders 3 days before each due date, on it, then every 3 days. */
  autoReminders: boolean;
}

export type SplitMethod = "even" | "custom" | "by-room";

export interface SplitShare {
  id: string;
  memberId: string;
  /** This member's part of the split. */
  amount: number;
  /** Paid back to whoever paid, or covered by the wallet. */
  settled: boolean;
  /** Marked as paid by hand, so it can be undone; not paid in the app. */
  confirmedManually: boolean;
  /** When they were last nudged to pay it. */
  lastNudgedAt: string | null;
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
  /** The day the money was spent, YYYY-MM-DD, when it was given. */
  spentOn?: string;
  /**
   * Its receipt, if it has one. A private file's link only works for a few
   * minutes after the splits load; null when it can't be opened.
   */
  receipt: { url: string | null } | null;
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
  /** When an organizer last nudged them to pay. */
  lastNudgedAt: string | null;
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
  /** Its own stay, YYYY-MM-DD; without them it's the whole trip. */
  checkIn?: string;
  checkOut?: string;
  /** Added from a room type on a hotel booked through BRDRS. */
  fromBooking: boolean;
}

/* ---------- Documents & checklist ---------- */

export type DocVisibility = "everyone" | "organizers";
export type FileType = "pdf" | "img" | "doc";

/**
 * When the invite link stops working: never, when RSVPs close, or at the end
 * of a day, YYYY-MM-DD.
 */
export type InviteExpiry =
  { kind: "never" } | { kind: "rsvp-deadline" } | { kind: "date"; day: string };

export interface TripDocument {
  id: string;
  name: string;
  fileType: FileType;
  /**
   * A private file's link works for a few minutes, so ask for a fresh one to
   * open it. Older public ones can be any link a member sent: check it with
   * fileLink. Null when the file service couldn't sign one.
   */
  url: string | null;
  /** Uploaded privately: only people who can see it can open it. */
  isPrivate: boolean;
  /** The backend's code for what it is, like "PASSPORT". */
  docType: string;
  /** The name of who uploaded it; null if they've left. */
  uploadedBy: string | null;
  /** Whose document it is, which can be someone other than the uploader. */
  ownerId: string | null;
  /** Null when they've left or declined. */
  ownerName: string | null;
  /** In bytes; null for documents added before sizes were saved. */
  fileSize: number | null;
  /** The day it was added, YYYY-MM-DD. */
  addedAt: string;
  visibleTo: DocVisibility;
  /** A member reported it, and that hasn't been reviewed yet. */
  reported: boolean;
  /** Why, and who said so, when it's reported. */
  report: { reason: string | null; by: string | null } | null;
}

export interface DocSettings {
  /** Members can upload their own passports and tickets. */
  membersCanUpload: boolean;
  /** Who sees a new upload unless an organizer picks otherwise. */
  defaultVisibility: DocVisibility;
  /** Types of document every member must upload, like "PASSPORT". */
  required: string[];
  /** More types only organizers see, besides passports and visas. */
  sensitive: string[];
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
  /** For everyone going, it's done once they all have. */
  done: boolean;
  /** Each person ticks it for themselves, like "Sunscreen". */
  everyone: {
    doneByMe: boolean;
    /** Members who've ticked it. */
    doneBy: { id: string; name: string }[];
    /** Everyone who hasn't declined. */
    outOf: number;
  } | null;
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
  fromId: string;
  from: string;
  /** Null when it's owed to the group wallet. */
  toId: string | null;
  to: string;
  amount: number;
  /** Splits between the two of them, or the rest of their wallet share. */
  reason: "splits" | "share";
}

/** Money paid back to someone, or what they'd get back. */
export interface Refund {
  memberId: string | null;
  name: string | null;
  amount: number;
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
    /**
     * What each person who paid in would get back: in proportion to what
     * they paid, never more.
     */
    refundPreview: Refund[];
    recipients: number;
    /** What happened to it; null until the trip is closed. */
    choice: LeftoverChoice | null;
  };
  /** What was paid back when the trip closed, oldest first. */
  refunds: Refund[];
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
  | {
      kind: "file";
      name: string;
      /**
       * A private file's link works for about 5 minutes after the messages
       * load; null when it couldn't be made.
       */
      url: string | null;
      sizeKb?: number;
      isPrivate: boolean;
    }
  | { kind: "location"; name: string; address: string };

export interface ChatMessage {
  id: string;
  /** A notice from BRDRS, like "Tolu locked Eko Hotels"; it has no author. */
  system?: boolean;
  /** Member who sent it, unless they've left the trip. */
  authorId?: string;
  /** Who sent it, kept after they leave. */
  authorName?: string;
  text: string;
  at: string;
  /** Taken down by whoever sent it, or an organizer. */
  deleted?: boolean;
  /** A split request shared in the chat. */
  splitId?: string;
  attachment?: ChatAttachment;
  /** Set on announcements: who they went to. */
  announcement?: AnnouncementAudience;
  /** Members who have read it, for your own messages. */
  seenBy?: number;
}

export interface TripChat {
  /** Oldest first: the latest page, and any earlier ones loaded since. */
  messages: ChatMessage[];
  pinned: ChatMessage | null;
  /** You turned off chat notifications for yourself. */
  muted: boolean;
  /** Where earlier messages start, or null when these are all of them. */
  earlierBefore: string | null;
  /** Shared in the chat so far, counting messages not loaded. */
  files: number;
  locations: number;
  /** Messages you sent that aren't saved yet, oldest first. */
  outgoing: OutgoingMessage[];
  /** Messages from others you haven't read. */
  unread: number;
}

/** Shown in the chat straight away, before the backend has saved it. */
export interface OutgoingMessage {
  /** Only known in this browser. */
  localId: string;
  text: string;
  /** A file being sent instead of text. */
  file?: { name: string; sizeKb: number };
  at: string;
  /** It didn't send; you can send it again or remove it. */
  failed: boolean;
}

/** Plans copied into the trip from a solo itinerary. */
export interface ItineraryImport {
  fromTitle: string | null;
  plans: number;
  /** False once any of them is locked. */
  canUndo: boolean;
}

export type PlanCategory =
  | "Experience"
  | "Food"
  | "Nightlife"
  | "Transport"
  | "Stay"
  | "Flight"
  | "eSIM"
  | "Shopping"
  | "Other";

/**
 * "held": on the itinerary, but not booked or paid for.
 * "in-poll": waiting on a poll; its price comes from the poll's options.
 * "needs-approval": a co-organizer added it over the approval limit, so the
 * organizer has to approve it before anyone else can lock it.
 */
export type PlanStatus = "locked" | "held" | "in-poll" | "needs-approval";

/** "now" charges the wallet; "auto" locks once everyone going has paid. */
export type LockMode = "now" | "auto";

export interface Plan {
  id: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  /** 24-hour "HH:MM"; null for all day. */
  time: string | null;
  title: string;
  category: PlanCategory;
  /**
   * Per person, in the trip's currency. A fixed price, like a room's, is
   * shared between the people going.
   */
  pricePerPerson: number;
  /** For everyone going; what locking it charges, if the wallet pays. */
  total: number;
  /** How many members are booked in. */
  going: number;
  /** Who's going to it. */
  attendees: { id: string; name: string }[];
  /** Booked and paid outside BRDRS, so locking it charged nothing. */
  bookedElsewhere: boolean;
  bookingRef?: string;
  status: PlanStatus;
  pollId?: string;
  /** Lock automatically once everyone going has paid. */
  autoLock?: boolean;
  /** When the hold with the supplier lapses, if there is one. */
  heldUntil?: string;
  /** Spots you booked through your solo itinerary, before the import. */
  bookedSpots: number;
  /** Spots still to add for everyone going. */
  needsSpots: number;
  /** Who it's booked with, when it came from BRDRS. Its price is theirs. */
  supplier?: string;
  /**
   * Each person going pays their own share, through the ledger, instead of
   * the group wallet paying for it.
   */
  eachPays: boolean;
}

/** Something bookable on BRDRS, at one of the supplier's locations. */
export interface BrdrsOffering {
  /** The same offering can be sold at several locations. */
  key: string;
  offeringId: string;
  branchId: string;
  title: string;
  supplier: string;
  category: PlanCategory;
  /** What's included, or its description. */
  summary: string | null;
  imageUrl: string | null;
  location: string;
  price: number;
  /** Per head; otherwise a fixed price, like a room for a night. */
  perPerson: boolean;
  /** "per person", "per night" */
  unit: string;
  /** For the people it was searched for. */
  total: number;
  /** YYYY-MM-DD, when it was searched for a day. */
  freeCancellationUntil: string | null;
  /** Over your approval limit, so the organizer would have to approve it. */
  overApprovalLimit: boolean;
}

/** Which BRDRS offering, and where. */
export type OfferingRef = Pick<BrdrsOffering, "offeringId" | "branchId">;

export interface PollOption {
  id: string;
  label: string;
  votes: number;
  /** Per person, in the trip's currency, if this option wins. */
  pricePerPerson?: number;
}

/** What people vote on. */
export type PollKind = "places" | "dates" | "other";

export interface Poll {
  id: string;
  question: string;
  kind: PollKind;
  /** The day of the trip whose plan it decides; none when it adds no plan. */
  date?: string;
  /** Its winner becomes a plan on the itinerary. Dates polls don't. */
  addsPlan: boolean;
  /** Who started it. */
  createdBy: string;
  status: "open" | "closed";
  closesOn?: string;
  closedOn?: string;
  /** Still open, but its voting time has passed. */
  votingEnded: boolean;
  /** The top choice is added when voting closes; otherwise you close it. */
  autoAddWinner: boolean;
  options: PollOption[];
  /** Members who have voted. */
  voted: number;
  /** Members who can vote: those going, or maybe. */
  voters: number;
  /** The itinerary plan the winner fills in. */
  planId?: string;
  winnerId?: string;
  winnerAdded: boolean;
}

export type ReminderChannel = "push" | "sms" | "email";
