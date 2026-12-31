/**
 * Invite links: /group-trips/join/:code. Anyone can preview the trip; joining
 * needs a signed-in account.
 */
import { LIVE } from "@/config/env";
import { api } from "@/services/api/client";
import { toDay, tripUrl } from "@/services/trips";
import type { Currency } from "@/types/trip";

interface BackendInvite {
  name: string;
  destination: string;
  startDate: string | null;
  endDate: string | null;
  coverImageUrl: string | null;
  note: string | null;
  budgetPerPerson: number | string | null;
  currency: Currency;
  organizer: string;
  requiresApproval: boolean;
  /** What this link asks one person to do. The trip's shared link has none. */
  role?: "ORGANIZER" | "CO_ORGANIZER" | "MEMBER" | null;
  /** What whoever invited this person wrote to them. */
  message?: string | null;
  questions?: string[];
  placesLeft?: number | null;
  deposit?: { amount: number } | null;
  payments?: { dueDate: string }[];
  /** Where you stand, when you're signed in and on it already. */
  mine?: { rsvp: string } | null;
}

export interface InvitePreview {
  name: string;
  destination: string;
  /** ISO dates, YYYY-MM-DD. */
  startDate: string | null;
  endDate: string | null;
  coverImageUrl: string | null;
  note: string;
  /** 0 when there's no budget yet. */
  budgetPerPerson: number;
  currency: Currency;
  /** The organizer's name. */
  organizer: string;
  /** Joining sends the organizer a request instead. */
  requiresApproval: boolean;
  /** What the organizer asks everyone who wants to join. */
  questions: string[];
  full: boolean;
  /** What holds a place, and by when. */
  deposit?: { amount: number; due?: string };
  /** You're on it already. */
  joined: boolean;
  /** They want you to help run it. */
  helps: boolean;
}

export type JoinResult =
  | {
      status: "member";
      tripId: string;
      /** Whether you organize or co-organize it, so it opens here. */
      manages: boolean;
    }
  | { status: "requested"; tripId: string };

const codeUrl = (code: string) =>
  `/group-trips/join/${encodeURIComponent(code)}`;

export const invitesService = {
  /** Fails with a 404 for a wrong code or a cancelled trip, and a 410 for a link that has ended. */
  preview: async (code: string): Promise<InvitePreview> => {
    const invite = await api.get<BackendInvite>(codeUrl(code), { auth: LIVE });
    const due = invite.payments?.[0]?.dueDate;
    return {
      name: invite.name,
      destination: invite.destination,
      startDate: invite.startDate && toDay(invite.startDate),
      endDate: invite.endDate && toDay(invite.endDate),
      coverImageUrl: invite.coverImageUrl,
      note: invite.message ?? invite.note ?? "",
      budgetPerPerson: Number(invite.budgetPerPerson) || 0,
      currency: invite.currency,
      organizer: invite.organizer,
      requiresApproval: invite.requiresApproval,
      questions: (invite.requiresApproval && invite.questions) || [],
      full: invite.placesLeft === 0,
      deposit: invite.deposit
        ? { amount: invite.deposit.amount, due: due && toDay(due) }
        : undefined,
      joined: !!invite.mine && invite.mine.rsvp !== "DECLINED",
      helps: invite.role === "CO_ORGANIZER",
    };
  },

  /**
   * Joins the trip, or asks to when it needs the organizer's approval. If
   * you're already on it, that's what it says.
   */
  join: async (
    code: string,
    message?: string,
    answers?: string[],
  ): Promise<JoinResult> => {
    const result = await api.post<
      | { status: "MEMBER"; tripId: string }
      | { status: "REQUESTED"; tripId: string; requestId: string }
    >(codeUrl(code), {
      message: message || undefined,
      answers: answers?.length ? answers : undefined,
    });
    if (result.status === "REQUESTED") {
      return { status: "requested", tripId: result.tripId };
    }
    // This app is for organizers, so it only opens trips you manage.
    const trip = await api
      .get<{ myRole: string }>(tripUrl(result.tripId))
      .catch(() => null);
    return {
      status: "member",
      tripId: result.tripId,
      manages: trip?.myRole === "ORGANIZER" || trip?.myRole === "CO_ORGANIZER",
    };
  },
};
