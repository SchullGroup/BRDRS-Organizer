/**
 * Group trips, members, join requests and reminders from BRDRS-BACKEND's
 * /group-trips routes. Everything here maps between the backend's shapes
 * (upper-case enums, timestamps, decimal strings) and the app's types.
 */
import { api } from "@/services/api/client";
import type {
  ActivityItem,
  AssignableRole,
  Currency,
  CurrencyTotal,
  Dispute,
  DocRequest,
  InviteExpiry,
  JoinRequest,
  ManagerRole,
  Member,
  MemberRole,
  Readiness,
  ReadinessArea,
  ReadinessItem,
  AutomaticReminder,
  AutomaticReminderSlot,
  ReminderChannel,
  Rsvp,
  SentReminder,
  Trip,
  TripBasics,
  TripItineraryPart,
  TripLogisticsPart,
  TripMoneyPart,
  TripOverviewPart,
  TripRemotePart,
  TripsStats,
  TripStatus,
  TripSummary,
} from "@/types/trip";

/* ---------- Backend shapes ---------- */

type BackendStatus =
  "DRAFT" | "COLLECTING" | "LOCKED" | "SETTLED" | "CANCELLED";
type BackendRole = "ORGANIZER" | "CO_ORGANIZER" | "MEMBER" | "INVITEE";
type BackendRsvp = "PENDING" | "GOING" | "MAYBE" | "DECLINED";
/** Prisma decimals arrive as strings. */
type BackendDecimal = string | number | null;

interface BackendTripBasics {
  id: string;
  name: string;
  /** Null on a draft that doesn't have them yet. */
  destination: string | null;
  startDate: string | null;
  endDate: string | null;
  coverImageUrl: string | null;
  status: BackendStatus;
  currency: Currency;
}

interface BackendTripListItem extends BackendTripBasics {
  memberCount: number;
  going: number;
  wallet: { collected: number; target: number };
}

interface BackendTripList {
  stats: Omit<TripsStats, "byCurrency"> & {
    /** Each currency's own totals; never added together. */
    byCurrency: CurrencyTotal[];
  };
  trips: BackendTripListItem[];
  pagination: { page: number; limit: number; total: number };
}

interface BackendTrip extends BackendTripBasics {
  cities: string[];
  note: string | null;
  budgetPerPerson: BackendDecimal;
  /** TODO(backend): not on the trip yet; a draft needs somewhere to keep it. */
  depositAmount?: BackendDecimal;
  /** TODO(backend): not on the trip yet either. */
  depositRefundable?: boolean;
  /** TODO(backend): not on the trip yet. A draft needs it to remember the date; once the wallet is on, it's the first payment's. */
  depositDueDate?: string | null;
  maxGroupSize: number | null;
  rsvpDeadline: string | null;
  approvalThreshold: BackendDecimal;
  acceptedCurrencies: Currency[];
  requireJoinApproval: boolean;
  coOrganizersEditMoney: boolean;
  trustedContacts: boolean;
  settledAt: string | null;
  walletFrozen: boolean;
  myRole: BackendRole;
  inviteLinkExpiry: BackendInviteExpiry;
  inviteLinkExpiresAt: string | null;
  /** People who declined and excused members are left out. */
  stats: {
    collected: number;
    target: number;
    collectedPercent: number;
    fullyPaid: number;
    overdueAmount: number;
    overdueMembers: number;
  };
}

type BackendInviteExpiry = "NEVER" | "RSVP_DEADLINE" | "DATE";

/** What the invite link endpoints send back. */
interface BackendInviteShare {
  code: string;
  opens: number;
  expiry: BackendInviteExpiry;
  expiresAt: string | null;
}

interface BackendMember {
  id: string;
  userId: string | null;
  name: string;
  email: string | null;
  phoneNumber: string | null;
  role: BackendRole;
  rsvp: BackendRsvp;
  isExempt: boolean;
  payCurrency: Currency | null;
  paid: number;
  /**
   * What they pay: 0 if exempt, else their own share or the trip's budget,
   * plus their part of their room.
   */
  share: number;
  /** The part of `share` that is their room's cost. */
  roomShare: number;
  /** Their own RSVP date; null when the trip's deadline applies. */
  rsvpBy: string | null;
  /** TODO(backend): when they were added, so payments they missed can move to the next date. */
  addedAt?: string | null;
  lastActiveAt: string | null;
}

interface BackendMembers {
  members: BackendMember[];
  inviteLink: { code: string; opens: number };
}

interface BackendJoinRequest {
  id: string;
  name: string;
  message: string | null;
  createdAt: string;
}

type BackendCheck = "OK" | "WARN" | "FAIL";

interface BackendReadinessItem {
  key: Uppercase<ReadinessArea>;
  status: BackendCheck;
  title: string;
  detail: string;
  action: BackendReadinessAction | null;
}

type BackendReadinessAction =
  | "WALLET_SETUP"
  | "REMIND_RSVP"
  | "REMIND_PAYMENT"
  | "REQUEST_DOCUMENTS"
  | "ASSIGN_ROOMS"
  | "ADD_ROOM"
  | "APPROVE_PLANS"
  | "LOCK_PLANS"
  | "REVIEW_JOIN_REQUESTS"
  | "RESOLVE_DISPUTES";

interface BackendReadiness {
  ready: boolean;
  items: BackendReadinessItem[];
  actions: BackendReadinessItem[];
}

interface BackendActivity {
  at: string;
  type: string;
  text: string;
}

interface BackendDispute {
  id: string;
  title: string;
  description: string | null;
  amount: number | null;
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  resolution: string | null;
  raisedBy: string;
  createdAt: string;
  resolvedAt: string | null;
}

interface BackendReminder {
  id: string;
  kind: "PAYMENT" | "RSVP" | "DOCUMENTS";
  message: string;
  channels: string[];
  recipients: { memberId: string; name: string | null }[];
  docTypes: string[];
  repeatEveryDays: number | null;
  stopAt: string | null;
  stoppedAt: string | null;
  lastSentAt: string | null;
  createdAt: string;
}

/** An automatic instalment reminder: one person, one slot. */
interface BackendAutomaticReminder {
  memberId: string;
  name: string | null;
  installment: string | null;
  /** BEFORE, DUE, or OVERDUE_n: n rounds of 3 days late. */
  slot: string;
  sentAt: string;
}

/* ---------- Mapping ---------- */

const STATUSES: Record<BackendStatus, TripStatus> = {
  DRAFT: "draft",
  COLLECTING: "collecting",
  LOCKED: "locked",
  SETTLED: "settled",
  CANCELLED: "cancelled",
};

const ROLES: Record<BackendRole, MemberRole> = {
  ORGANIZER: "organizer",
  CO_ORGANIZER: "co-organizer",
  MEMBER: "member",
  INVITEE: "invitee",
};

const ASSIGNABLE_ROLES: Record<AssignableRole, BackendRole> = {
  "co-organizer": "CO_ORGANIZER",
  member: "MEMBER",
};

const RSVPS: Record<BackendRsvp, Rsvp> = {
  PENDING: "pending",
  GOING: "going",
  MAYBE: "maybe",
  DECLINED: "declined",
};

const CHANNELS: Record<ReminderChannel, string> = {
  push: "PUSH",
  sms: "SMS",
  email: "EMAIL",
};

/** Trip dates are midnight UTC, so the UTC day is the day that was picked. */
export const toDay = (timestamp: string) => timestamp.slice(0, 10);

/**
 * A deadline lasts until the end of its day in Nigeria (UTC+1), not the start
 * of it. Any later in UTC, and it'd show as the next day there.
 */
export const endOfDay = (day: string) => `${day}T22:59:59.000Z`;

const toBasics = (trip: BackendTripBasics): TripBasics => ({
  id: trip.id,
  name: trip.name,
  destination: trip.destination || null,
  startDate: trip.startDate && toDay(trip.startDate),
  endDate: trip.endDate && toDay(trip.endDate),
  status: STATUSES[trip.status],
  coverImageUrl: trip.coverImageUrl ?? undefined,
  currency: trip.currency,
});

const toSummary = (trip: BackendTripListItem): TripSummary => ({
  ...toBasics(trip),
  memberCount: trip.memberCount,
  going: trip.going,
  collected: trip.wallet.collected,
  target: trip.wallet.target,
});

function toMember(
  member: BackendMember,
  userId: string,
  budgetPerPerson: number,
): Member {
  // Their room is on top of the share they agreed to.
  const agreed = Math.round((member.share - member.roomShare) * 100) / 100;
  const ownShare = !member.isExempt && agreed !== budgetPerPerson;
  return {
    id: member.id,
    name: member.name,
    email: member.email ?? undefined,
    phone: member.phoneNumber ?? undefined,
    payCurrency: member.payCurrency ?? undefined,
    role: ROLES[member.role],
    rsvp: RSVPS[member.rsvp],
    paid: member.paid,
    exempt: member.isExempt,
    share: ownShare ? agreed : undefined,
    roomShare: member.isExempt ? 0 : member.roomShare,
    rsvpBy: member.rsvpBy && toDay(member.rsvpBy),
    addedAt: member.addedAt ? toDay(member.addedAt) : null,
    lastActiveAt: member.lastActiveAt,
    hasAccount: member.userId !== null,
    isYou: member.userId === userId,
  };
}

const toJoinRequest = (request: BackendJoinRequest): JoinRequest => ({
  id: request.id,
  name: request.name,
  message: request.message ?? undefined,
  requestedAt: request.createdAt,
});

const CHECK_STATES: Record<BackendCheck, ReadinessItem["state"]> = {
  OK: "done",
  WARN: "attention",
  FAIL: "blocked",
};

/** Where each readiness hint sends the organizer, within the trip. */
const ACTION_PATHS: Record<BackendReadinessAction, string> = {
  WALLET_SETUP: "wallet",
  REMIND_RSVP: "members?tab=pending",
  REMIND_PAYMENT: "members?tab=not-paid",
  REQUEST_DOCUMENTS: "docs",
  ASSIGN_ROOMS: "rooms",
  ADD_ROOM: "rooms",
  APPROVE_PLANS: "itinerary",
  LOCK_PLANS: "itinerary",
  REVIEW_JOIN_REQUESTS: "members",
  RESOLVE_DISPUTES: "splits#disputes",
};

const toReadinessItem = (item: BackendReadinessItem): ReadinessItem => ({
  id: item.key.toLowerCase() as ReadinessArea,
  label: item.title,
  detail: item.detail,
  state: CHECK_STATES[item.status],
  to: item.action && ACTION_PATHS[item.action],
});

const toReadiness = (readiness: BackendReadiness): Readiness => ({
  ready: readiness.ready,
  items: readiness.items.map(toReadinessItem),
  actions: readiness.actions.map(toReadinessItem),
});

const toActivity = (item: BackendActivity, index: number): ActivityItem => ({
  // Rows have no id of their own.
  id: `${item.at}-${index}`,
  type: item.type,
  text: item.text,
  at: item.at,
});

const DISPUTE_STATUSES: Record<BackendDispute["status"], Dispute["status"]> = {
  OPEN: "open",
  RESOLVED: "resolved",
  DISMISSED: "dismissed",
};

const toDispute = (dispute: BackendDispute): Dispute => ({
  id: dispute.id,
  title: dispute.title,
  description: dispute.description,
  amount: dispute.amount,
  status: DISPUTE_STATUSES[dispute.status],
  resolution: dispute.resolution,
  raisedBy: dispute.raisedBy,
  raisedAt: dispute.createdAt,
  resolvedAt: dispute.resolvedAt,
});

const REMINDER_KINDS: Record<BackendReminder["kind"], SentReminder["kind"]> = {
  PAYMENT: "payment",
  RSVP: "rsvp",
  DOCUMENTS: "documents",
};

const toSentReminder = (reminder: BackendReminder): SentReminder => ({
  id: reminder.id,
  kind: REMINDER_KINDS[reminder.kind],
  message: reminder.message,
  channels: reminder.channels.map((c) => c.toLowerCase() as ReminderChannel),
  memberIds: reminder.recipients.map((r) => r.memberId),
  recipients: reminder.recipients,
  docTypes: reminder.docTypes,
  repeatEveryDays: reminder.repeatEveryDays,
  stopOn: reminder.stopAt && toDay(reminder.stopAt),
  stopped: !!reminder.stoppedAt,
  lastSentAt: reminder.lastSentAt,
  sentAt: reminder.createdAt,
});

const toSlot = (slot: string): AutomaticReminderSlot => {
  if (slot === "BEFORE") return { when: "before" };
  const rounds = Number(slot.match(/^OVERDUE_(\d+)$/)?.[1]);
  return rounds ? { when: "overdue", days: rounds * 3 } : { when: "due" };
};

const toAutomaticReminder = (
  reminder: BackendAutomaticReminder,
): AutomaticReminder => ({
  memberId: reminder.memberId,
  name: reminder.name,
  instalment: reminder.installment,
  slot: toSlot(reminder.slot),
  sentAt: reminder.sentAt,
});

/** Who was asked for which document, and when they were last asked. */
const toDocRequests = (reminders: SentReminder[]): DocRequest[] =>
  reminders
    .filter((r) => r.kind === "documents")
    .flatMap((r) =>
      r.docTypes.flatMap((docType) =>
        r.memberIds.map((memberId) => ({
          docType,
          memberId,
          at: r.lastSentAt ?? r.sentAt,
        })),
      ),
    );

/* ---------- Requests ---------- */

/** What the trip form saves. */
export interface TripInput {
  name: string;
  /** Null on a draft that doesn't have one yet. */
  destination: string | null;
  /** YYYY-MM-DD; null on a draft without dates yet. */
  startDate: string | null;
  endDate: string | null;
  /** YYYY-MM-DD: it lasts until the end of that day in Nigeria. */
  rsvpDeadline: string | null;
  note: string;
  coverImageUrl?: string;
  /** What every amount is in. It can't change once there's money in the trip. */
  currency: Currency;
  budgetPerPerson: number | null;
  /** What holds a place. The wallet's payment dates are worked out from it. */
  deposit: number | null;
  depositBack?: boolean;
  /** YYYY-MM-DD: the last day to pay it. */
  depositDue?: string | null;
  maxGroupSize: number | null;
  approvalThreshold: number | null;
  currencies: Currency[];
  approveJoinRequests: boolean;
  coOrganizersEditMoney: boolean;
  trustedContacts: boolean;
}

/**
 * The form as the backend names it. Plain dates: the RSVP deadline one means
 * the end of that day in Nigeria.
 */
const toTripBody = (input: TripInput) => ({
  name: input.name,
  destination: input.destination,
  startDate: input.startDate,
  endDate: input.endDate,
  rsvpDeadline: input.rsvpDeadline,
  note: input.note || null,
  coverImageUrl: input.coverImageUrl ?? null,
  currency: input.currency,
  budgetPerPerson: input.budgetPerPerson,
  depositAmount: input.deposit,
  depositRefundable: input.depositBack ?? true,
  depositDueDate: (input.deposit && input.depositDue) || null,
  maxGroupSize: input.maxGroupSize,
  approvalThreshold: input.approvalThreshold,
  acceptedCurrencies: input.currencies,
  requireJoinApproval: input.approveJoinRequests,
  coOrganizersEditMoney: input.coOrganizersEditMoney,
  trustedContacts: input.trustedContacts,
});

type TripBody = ReturnType<typeof toTripBody>;

/** A trip as it's saved, in the form's terms, to compare the form with. */
const savedBody = (trip: Trip): TripBody => ({
  name: trip.name,
  destination: trip.destination,
  startDate: trip.startDate,
  endDate: trip.endDate,
  rsvpDeadline: trip.rsvpDeadline,
  note: trip.note || null,
  coverImageUrl: trip.coverImageUrl ?? null,
  currency: trip.currency,
  budgetPerPerson: trip.budgetPerPerson || null,
  depositAmount: trip.deposit,
  depositRefundable: trip.depositBack ?? true,
  depositDueDate: trip.depositDue ?? null,
  maxGroupSize: trip.maxGroupSize,
  approvalThreshold: trip.approvalThreshold,
  acceptedCurrencies: trip.currencies,
  requireJoinApproval: trip.approveJoinRequests,
  coOrganizersEditMoney: trip.coOrganizersEditMoney,
  trustedContacts: trip.trustedContacts,
});

const sameValue = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b)
    ? JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())
    : a === b;

/**
 * Only what the form changed: the backend keeps whatever is left out. A
 * draft without a destination or dates leaves them out instead of clearing
 * them.
 */
function tripChanges(input: TripInput, trip: Trip) {
  const next = toTripBody(input);
  const saved = savedBody(trip);
  return Object.fromEntries(
    (Object.keys(next) as (keyof TripBody)[]).flatMap((key) =>
      sameValue(next[key], saved[key]) ||
      (next[key] === null &&
        ["destination", "startDate", "endDate"].includes(key))
        ? []
        : [[key, next[key]]],
    ),
  );
}

/**
 * How a cancelled trip shares what can't be got back: by what each person
 * paid, or the same amount from everyone.
 */
export type LossShare = "by-amount" | "evenly";

/** An invitee's email or phone number; each is reached by what they have. */
export type Invitee =
  { name: string; email: string } | { name: string; phoneNumber: string };

/** The invite form: who, and what applies to all of them. */
export interface InviteInput {
  invitees: Invitee[];
  role: "invitee" | "co-organizer";
  /** Their own RSVP date, YYYY-MM-DD, instead of the trip's. */
  rsvpBy?: string;
  /** Sent instead of the standard invite text. */
  message?: string;
}

export interface InviteResult {
  invited: number;
  /** People who were already on the trip. */
  skippedDuplicates: number;
}

/** Asks people to pay their share, or to answer the RSVP. */
export type ReminderKind = "payment" | "rsvp";

export interface ReminderInput {
  kind: ReminderKind;
  /** RSVP reminders only go to those of them who haven't answered. */
  memberIds: string[];
  channels: ReminderChannel[];
  message: string;
  /**
   * Sends again this often to anyone who still hasn't paid or answered;
   * null to send once.
   */
  repeatEveryDays: number | null;
  /** The last day it repeats, YYYY-MM-DD. */
  stopOn?: string;
}

/** Who a reminder would go to, and what the first few would get. */
export interface ReminderPreview {
  count: number;
  messages: { memberId: string; name: string; text: string; sms: string }[];
}

const toReminderBody = ({
  kind,
  memberIds,
  channels,
  message,
  repeatEveryDays,
  stopOn,
}: ReminderInput) => ({
  kind: kind === "rsvp" ? "RSVP" : "PAYMENT",
  memberIds,
  onlyUnanswered: kind === "rsvp",
  channels: channels.map((c) => CHANNELS[c]),
  message,
  repeatEveryDays,
  // A plain day lasts until its end in Nigeria.
  stopAt: repeatEveryDays && stopOn ? stopOn : undefined,
});

/** The most trips the list returns at once. */
const PAGE_SIZE = 100;

/** A date's expiry is the end of its day, sent as 22:59:59 UTC. */
function toInviteExpiry(
  expiry: BackendInviteExpiry,
  expiresAt: string | null,
): InviteExpiry {
  if (expiry === "RSVP_DEADLINE") return { kind: "rsvp-deadline" };
  if (expiry === "DATE" && expiresAt) {
    return { kind: "date", day: toDay(expiresAt) };
  }
  return { kind: "never" };
}

/** The invite link's parts of a trip, from what its endpoints send back. */
const toInviteLink = (share: BackendInviteShare) => ({
  inviteCode: share.code,
  inviteOpens: share.opens,
  inviteExpiry: toInviteExpiry(share.expiry, share.expiresAt),
});

export const tripUrl = (tripId: string, path = "") =>
  `/group-trips/${encodeURIComponent(tripId)}${path}`;

const memberUrl = (tripId: string, memberId: string) =>
  tripUrl(tripId, `/members/${encodeURIComponent(memberId)}`);

const listPage = (page: number) =>
  api.get<BackendTripList>("/group-trips", {
    query: { page, limit: PAGE_SIZE },
  });

export const tripsService = {
  /** Every trip you organize or co-organize, with totals across them. */
  list: async (): Promise<{ trips: TripSummary[]; stats: TripsStats }> => {
    const first = await listPage(1);
    const trips = [...first.trips];
    const pages = Math.ceil(first.pagination.total / PAGE_SIZE);
    for (let page = 2; page <= pages; page++) {
      trips.push(...(await listPage(page)).trips);
    }
    return { trips: trips.map(toSummary), stats: first.stats };
  },

  /**
   * What the overview shows besides the trip: its activity, whether it's on
   * track, disputes and the reminders sent. Organizers and co-organizers only.
   */
  overview: async (tripId: string): Promise<TripOverviewPart> => {
    const [activity, readiness, disputes, history] = await Promise.all([
      api.get<BackendActivity[]>(tripUrl(tripId, "/activity"), {
        query: { limit: 50 },
      }),
      api.get<BackendReadiness>(tripUrl(tripId, "/readiness")),
      api.get<{ open: number; disputes: BackendDispute[] }>(
        tripUrl(tripId, "/disputes"),
      ),
      api.get<{
        reminders: BackendReminder[];
        automatic?: BackendAutomaticReminder[];
      }>(tripUrl(tripId, "/reminders")),
    ]);
    const reminders = history.reminders.map(toSentReminder);
    return {
      activity: activity.map(toActivity),
      readiness: toReadiness(readiness),
      disputes: disputes.disputes.map(toDispute),
      reminders,
      automaticReminders: (history.automatic ?? []).map(toAutomaticReminder),
      docRequests: toDocRequests(reminders),
    };
  },

  /**
   * A trip with its members and join requests, but not its money,
   * itinerary, rooms, documents or checklist. Fails with a 403 for anyone
   * who isn't its organizer or a co-organizer, and for trips that don't
   * exist.
   */
  get: async (
    tripId: string,
    userId: string,
  ): Promise<
    Omit<
      TripRemotePart,
      | keyof TripMoneyPart
      | keyof TripItineraryPart
      | keyof TripLogisticsPart
      | keyof TripOverviewPart
    >
  > => {
    const [trip, { members, inviteLink }, joinRequests] = await Promise.all([
      api.get<BackendTrip>(tripUrl(tripId)),
      api.get<BackendMembers>(tripUrl(tripId, "/members")),
      api.get<BackendJoinRequest[]>(tripUrl(tripId, "/join-requests")),
    ]);
    const budgetPerPerson = Number(trip.budgetPerPerson ?? 0);
    return {
      ...toBasics(trip),
      // For any other role, the join requests call has already failed.
      myRole: ROLES[trip.myRole] as ManagerRole,
      figures: {
        collected: trip.stats.collected,
        target: trip.stats.target,
        collectedPercent: trip.stats.collectedPercent,
        fullyPaid: trip.stats.fullyPaid,
        overdueAmount: trip.stats.overdueAmount,
        overdueMembers: trip.stats.overdueMembers,
      },
      rsvpDeadline: trip.rsvpDeadline && toDay(trip.rsvpDeadline),
      note: trip.note ?? "",
      budgetPerPerson,
      deposit: Number(trip.depositAmount ?? 0) || null,
      depositBack: trip.depositRefundable ?? true,
      depositDue: trip.depositDueDate ? toDay(trip.depositDueDate) : null,
      maxGroupSize: trip.maxGroupSize,
      cities: trip.cities,
      approvalThreshold:
        trip.approvalThreshold === null ? null : Number(trip.approvalThreshold),
      currencies: trip.acceptedCurrencies,
      approveJoinRequests: trip.requireJoinApproval,
      coOrganizersEditMoney: trip.coOrganizersEditMoney,
      trustedContacts: trip.trustedContacts,
      settledAt: trip.settledAt,
      walletFrozen: trip.walletFrozen,
      inviteCode: inviteLink.code,
      inviteOpens: inviteLink.opens,
      inviteExpiry: toInviteExpiry(
        trip.inviteLinkExpiry,
        trip.inviteLinkExpiresAt,
      ),
      members: members.map((m) => toMember(m, userId, budgetPerPerson)),
      joinRequests: joinRequests.map(toJoinRequest),
    };
  },

  /**
   * Returns the new trip's id. A draft needs only its name; a trip that goes live needs a destination and dates too.
   */
  create: async (input: TripInput, isDraft: boolean): Promise<string> => {
    const body = Object.fromEntries(
      Object.entries(toTripBody(input)).filter(([, v]) => v !== null),
    );
    const trip = await api.post<{ id: string }>("/group-trips", {
      ...body,
      isDraft,
    });
    return trip.id;
  },

  /**
   * Saves what the form changed, and takes a draft live with `publish` (a 400
   * until it has a destination and dates). Co-organizers can change anything
   * but money settings, unless the organizer lets them, and that switch.
   */
  update: async (trip: Trip, input: TripInput, publish: boolean) => {
    const changes = tripChanges(input, trip);
    if (!publish && !Object.keys(changes).length) return;
    await api.patch(tripUrl(trip.id), {
      ...changes,
      ...(publish && { publish: true }),
    });
  },

  /** Keeps the invitation in step when the deposit is changed in the group wallet. */
  setDeposit: async (
    tripId: string,
    deposit: { amount: number; due: string | null } | null,
  ) => {
    await api.patch(tripUrl(tripId), {
      depositAmount: deposit?.amount ?? null,
      depositDueDate: deposit?.due ?? null,
    });
  },

  /**
   * Refunds what's left in the wallet in proportion to what each paid,
   * tells everyone, and closes the trip to changes. Organizer only.
   */
  cancel: async (tripId: string, reason?: string, shareLoss?: LossShare) => {
    // TODO(backend): it always shares by what each paid; take `shareLoss`.
    await api.post(tripUrl(tripId, "/cancel"), {
      reason: reason || undefined,
      shareLoss: shareLoss === "evenly" ? "EVENLY" : undefined,
    });
  },

  /**
   * For drafts and cancelled trips that never had money or splits: a 409
   * otherwise. Takes the itinerary and private files with it. Organizer only.
   */
  delete: async (tripId: string) => {
    await api.delete(tripUrl(tripId));
  },

  /** The person who raised it is told what was decided. */
  resolveDispute: async (
    tripId: string,
    disputeId: string,
    status: "resolved" | "dismissed",
    resolution: string,
  ) => {
    await api.patch(
      tripUrl(tripId, `/disputes/${encodeURIComponent(disputeId)}`),
      { status: status === "resolved" ? "RESOLVED" : "DISMISSED", resolution },
    );
  },

  /**
   * Emails or texts each person, by whichever they have, or notifies them in
   * the app when they have an account. People already on the trip are
   * skipped.
   */
  invite: (tripId: string, { invitees, role, rsvpBy, message }: InviteInput) =>
    api.post<InviteResult>(tripUrl(tripId, "/members"), {
      invitees: invitees.map((invitee) => ({
        ...invitee,
        channel: "phoneNumber" in invitee ? "SMS" : "EMAIL",
      })),
      // Left out, they're a plain invitee until they answer.
      role: role === "co-organizer" ? "CO_ORGANIZER" : undefined,
      // A plain day lasts until its end in Nigeria.
      rsvpBy: rsvpBy || undefined,
      message,
    }),

  /** Only the organizer can change roles. */
  setMemberRole: async (
    tripId: string,
    memberId: string,
    role: AssignableRole,
  ) => {
    await api.patch(memberUrl(tripId, memberId), {
      role: ASSIGNABLE_ROLES[role],
    });
  },

  /** The organizer can be excused too. */
  setMemberExempt: async (
    tripId: string,
    memberId: string,
    isExempt: boolean,
  ) => {
    await api.patch(memberUrl(tripId, memberId), { isExempt });
  },

  /**
   * Fails with a 409 for someone who has paid in, owes for a split, or is
   * owed for one they paid. Their documents and files are deleted too.
   */
  removeMember: async (tripId: string, memberId: string) => {
    await api.delete(memberUrl(tripId, memberId));
  },

  decideJoinRequest: async (
    tripId: string,
    requestId: string,
    decision: "APPROVE" | "DENY",
  ) => {
    await api.post(
      tripUrl(tripId, `/join-requests/${encodeURIComponent(requestId)}`),
      { decision },
    );
  },

  /** Unlike trip updates, co-organizers can change this. */
  setInviteExpiry: async (tripId: string, expiry: InviteExpiry) =>
    toInviteLink(
      await api.patch<BackendInviteShare>(tripUrl(tripId, "/invite-link"), {
        expiry:
          expiry.kind === "date"
            ? "DATE"
            : expiry.kind === "rsvp-deadline"
              ? "RSVP_DEADLINE"
              : "NEVER",
        expiresAt: expiry.kind === "date" ? endOfDay(expiry.day) : null,
      }),
    ),

  /**
   * The organizer's own words at the end of the link. The old one stops
   * working. TODO(backend): take `code` here, and answer 409 when another
   * trip has it.
   */
  setInviteCode: async (tripId: string, code: string) =>
    toInviteLink(
      await api.patch<BackendInviteShare>(tripUrl(tripId, "/invite-link"), {
        code,
      }),
    ),

  /** A new link: the old one stops working, and opens count from 0. */
  resetInviteLink: async (tripId: string) =>
    toInviteLink(
      await api.post<BackendInviteShare>(tripUrl(tripId, "/invite-link/reset")),
    ),

  /**
   * Sends a reminder and returns how many people it went to. {first name},
   * {amount owed} (their share and splits), {due date} (their next unpaid
   * instalment's) and {deadline} in the message are filled in for each person.
   */
  sendReminder: async (tripId: string, reminder: ReminderInput) => {
    const { sentTo } = await api.post<{ sentTo: number }>(
      tripUrl(tripId, "/reminders"),
      toReminderBody(reminder),
    );
    return sentTo;
  },

  /** Sends nothing. */
  previewReminder: (tripId: string, reminder: ReminderInput) =>
    api.post<ReminderPreview>(
      tripUrl(tripId, "/reminders/preview"),
      toReminderBody(reminder),
    ),
};
