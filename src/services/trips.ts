/**
 * Group trips, members, join requests and reminders from BRDRS-BACKEND's
 * /group-trips routes. Everything here maps between the backend's shapes
 * (upper-case enums, timestamps, decimal strings) and the app's types.
 */
import { api } from "@/services/api/client";
import type {
  AssignableRole,
  Currency,
  InviteExpiry,
  JoinRequest,
  ManagerRole,
  Member,
  MemberRole,
  ReminderChannel,
  Rsvp,
  Trip,
  TripBasics,
  TripItineraryPart,
  TripLogisticsPart,
  TripMoneyPart,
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
  destination: string;
  startDate: string;
  endDate: string;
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
  stats: TripsStats;
  trips: BackendTripListItem[];
  pagination: { page: number; limit: number; total: number };
}

interface BackendTrip extends BackendTripBasics {
  cities: string[];
  note: string | null;
  budgetPerPerson: BackendDecimal;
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
  /** What they pay: 0 if exempt, else their own share or the trip's budget. */
  share: number;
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
  destination: trip.destination,
  startDate: toDay(trip.startDate),
  endDate: toDay(trip.endDate),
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
  const ownShare = !member.isExempt && member.share !== budgetPerPerson;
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
    share: ownShare ? member.share : undefined,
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

/* ---------- Requests ---------- */

/** What the trip form saves. */
export interface TripInput {
  name: string;
  destination: string;
  /** YYYY-MM-DD. */
  startDate: string;
  endDate: string;
  rsvpDeadline: string | null;
  note: string;
  coverImageUrl?: string;
  budgetPerPerson: number | null;
  maxGroupSize: number | null;
  approvalThreshold: number | null;
  currencies: Currency[];
  approveJoinRequests: boolean;
  coOrganizersEditMoney: boolean;
  trustedContacts: boolean;
}

/** Trip settings the form doesn't show. */
type HiddenSettings = Pick<Trip, "currency" | "cities">;

/**
 * Every setting, every time. When an update leaves out one that has a default
 * (cities, currency, the toggles…), the backend resets it to that default.
 */
const toTripBody = (
  input: TripInput,
  { currency, cities }: HiddenSettings,
) => ({
  name: input.name,
  destination: input.destination,
  cities,
  startDate: input.startDate,
  endDate: input.endDate,
  rsvpDeadline: input.rsvpDeadline && endOfDay(input.rsvpDeadline),
  note: input.note || null,
  coverImageUrl: input.coverImageUrl ?? null,
  budgetPerPerson: input.budgetPerPerson,
  currency,
  maxGroupSize: input.maxGroupSize,
  approvalThreshold: input.approvalThreshold,
  acceptedCurrencies: input.currencies,
  requireJoinApproval: input.approveJoinRequests,
  coOrganizersEditMoney: input.coOrganizersEditMoney,
  trustedContacts: input.trustedContacts,
});

/** How people are invited: by email, or by phone number for SMS. */
export type InviteBy = "email" | "phone";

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
  stopAt: repeatEveryDays && stopOn ? endOfDay(stopOn) : undefined,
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
      keyof TripMoneyPart | keyof TripItineraryPart | keyof TripLogisticsPart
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
      rsvpDeadline: trip.rsvpDeadline && toDay(trip.rsvpDeadline),
      note: trip.note ?? "",
      budgetPerPerson,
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

  /** Returns the new trip's id. Its amounts are in naira. */
  create: async (input: TripInput, isDraft: boolean): Promise<string> => {
    const trip = await api.post<{ id: string }>("/group-trips", {
      ...toTripBody(input, { currency: "NGN", cities: [] }),
      isDraft,
    });
    return trip.id;
  },

  /**
   * Saves a trip, and takes it out of draft with `publish`. Only the organizer
   * can: the body always has money settings co-organizers can't change.
   */
  update: async (
    tripId: string,
    input: TripInput,
    hidden: HiddenSettings,
    publish: boolean,
  ) => {
    await api.patch(tripUrl(tripId), { ...toTripBody(input, hidden), publish });
  },

  /**
   * Changes just the standard share. Only the organizer can: the settings that
   * have to go with it include one co-organizers can't send.
   */
  setBudget: async (trip: Trip, budgetPerPerson: number) => {
    await api.patch(tripUrl(trip.id), {
      budgetPerPerson,
      // The ones the backend would otherwise reset; see toTripBody.
      cities: trip.cities,
      currency: trip.currency,
      acceptedCurrencies: trip.currencies,
      requireJoinApproval: trip.approveJoinRequests,
      coOrganizersEditMoney: trip.coOrganizersEditMoney,
      trustedContacts: trip.trustedContacts,
    });
  },

  /**
   * Emails or texts each person, or notifies them in the app when they have
   * an account. One channel per request.
   */
  invite: (
    tripId: string,
    { invitees, role, rsvpBy, message }: InviteInput,
    by: InviteBy,
  ) =>
    api.post<InviteResult>(tripUrl(tripId, "/members"), {
      invitees,
      channel: by === "phone" ? "SMS" : "EMAIL",
      // Left out, they're a plain invitee until they answer.
      role: role === "co-organizer" ? "CO_ORGANIZER" : undefined,
      rsvpBy: rsvpBy ? endOfDay(rsvpBy) : undefined,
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

  setMemberExempt: async (
    tripId: string,
    memberId: string,
    isExempt: boolean,
  ) => {
    await api.patch(memberUrl(tripId, memberId), { isExempt });
  },

  /** Fails with a 409 for someone who has already paid in. */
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

  /** A new link: the old one stops working, and opens count from 0. */
  resetInviteLink: async (tripId: string) =>
    toInviteLink(
      await api.post<BackendInviteShare>(tripUrl(tripId, "/invite-link/reset")),
    ),

  /**
   * Sends a reminder and returns how many people it went to. {first name},
   * {amount owed}, {due date} and {deadline} in the message are filled in
   * for each person.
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
