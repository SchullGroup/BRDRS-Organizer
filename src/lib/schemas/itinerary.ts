import { z } from "zod";
import type {
  BrdrsOffering,
  OfferingRef,
  PlanCategory,
  PollKind,
  Trip,
} from "@/types/trip";
import {
  formatShortDate,
  parseAmount,
  startOfToday,
  toISODate,
} from "../format";
import { tripDays } from "../itinerary";

/** The kinds of plan the forms offer. */
export const PLAN_CATEGORIES = [
  "Experience",
  "Food",
  "Nightlife",
  "Transport",
  "Stay",
] as const satisfies readonly PlanCategory[];

/** What Add plan saves. */
export interface PlanInput {
  title: string;
  category: PlanCategory;
  /** YYYY-MM-DD, and which day of the trip that is, from 1. */
  date: string;
  day: number;
  /** "HH:MM", or null for all day. */
  time: string | null;
  /** Typed in; a BRDRS offering brings its own. */
  pricePerPerson: number;
  /** Booked on BRDRS, rather than typed in. */
  offering?: OfferingRef;
  /** Hold it with the supplier for 48 hours; BRDRS offerings only. */
  holdSpots: boolean;
  /**
   * Booked and paid outside BRDRS: it goes on locked, and nothing is held,
   * approved or charged. Typed-in plans only.
   */
  alreadyBooked: boolean;
  /** The booking's reference, for a plan booked elsewhere. */
  bookingRef?: string;
  /**
   * Locking it shares the cost between the people going, through the
   * ledger, instead of the group wallet paying.
   */
  eachPays: boolean;
  /** Only these people; null for everyone going. */
  memberIds: string[] | null;
}

/** Who's going: everyone going on the trip, or only some of them. */
export type PlanGoing = "everyone" | "some";

export interface PlanFormValues {
  title: string;
  category: PlanCategory;
  /** A day of the trip, YYYY-MM-DD. */
  date: string;
  /** 24-hour "HH:MM", or empty for all day. */
  time: string;
  /** As typed, without grouping; the input adds it. */
  pricePerPerson: string;
  going: PlanGoing;
  /** Used for "some". */
  memberIds: string[];
  /** Picked from BRDRS; its price and kind come with it. */
  offering: BrdrsOffering | null;
  holdSpots: boolean;
  alreadyBooked: boolean;
  bookingRef: string;
  /** How it's paid: each person, or the group wallet. */
  eachPays: boolean;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const onTrip = (trip: Trip) => {
  const days = tripDays(trip);
  return z
    .string()
    .refine((day) => days.includes(day), "Choose a day of the trip");
};

/** Members going on the trip, who plans are for. */
export const goingMembers = (trip: Trip) =>
  trip.members.filter((m) => m.rsvp === "going");

export const planSchema = (trip: Trip) =>
  z
    .object({
      title: z
        .string()
        .trim()
        .min(1, "Say what the plan is, like “Beach day”")
        .max(80, "Keep it under 80 characters"),
      // Chips offer the form's kinds, and an imported plan keeps its own.
      category: z.custom<PlanCategory>((v) => typeof v === "string"),
      date: onTrip(trip),
      time: z
        .string()
        .refine((time) => !time || TIME.test(time), "Choose a time"),
      pricePerPerson: z
        .string()
        .min(1, "Enter the price per person, or 0 if it's free")
        .transform(parseAmount)
        .pipe(z.number({ error: "Enter numbers only" }).min(0)),
      going: z.enum(["everyone", "some"]),
      memberIds: z.array(z.string()),
      offering: z.custom<BrdrsOffering | null>(),
      holdSpots: z.boolean(),
      alreadyBooked: z.boolean(),
      bookingRef: z.string().trim().max(60, "Keep it under 60 characters"),
      eachPays: z.boolean(),
    })
    .transform((values, ctx): PlanInput => {
      const going =
        values.going === "everyone"
          ? goingMembers(trip).length
          : values.memberIds.length;
      if (!going) {
        ctx.addIssue({
          code: "custom",
          path: ["memberIds"],
          message:
            values.going === "everyone"
              ? "Nobody has said they're going yet. Pick people instead."
              : "Pick at least one person",
        });
        return z.NEVER;
      }
      return {
        title: values.title,
        category: values.category,
        date: values.date,
        day: tripDays(trip).indexOf(values.date) + 1,
        time: values.time || null,
        pricePerPerson: values.pricePerPerson,
        offering: values.offering
          ? {
              offeringId: values.offering.offeringId,
              branchId: values.offering.branchId,
            }
          : undefined,
        holdSpots: !!values.offering && values.holdSpots,
        alreadyBooked: !values.offering && values.alreadyBooked,
        bookingRef:
          !values.offering && values.alreadyBooked
            ? values.bookingRef || undefined
            : undefined,
        eachPays: values.eachPays,
        memberIds: values.going === "everyone" ? null : values.memberIds,
      };
    });

/* ---------- Polls ---------- */

export const MIN_OPTIONS = 2;
/** The most the backend lets a poll have. */
export const MAX_OPTIONS = 8;

export interface PollOptionValues {
  /** For React keys only. */
  key: string;
  /** A name, or for dates, YYYY-MM-DD. */
  label: string;
  /** As typed; places only, and optional. */
  price: string;
  /** Picked from BRDRS, which sets its price. */
  offering?: BrdrsOffering;
}

export interface PollFormValues {
  question: string;
  kind: PollKind;
  options: PollOptionValues[];
  /** Add the top choice when voting closes, or close it yourself. */
  addWinner: boolean;
  /** Places only. */
  category: PlanCategory;
  /** The day whose plan it decides, YYYY-MM-DD; not for dates polls. */
  date: string;
  /** Places only. */
  time: string;
  closesOn: string;
}

/** Dates polls decide when, not what, so they put no plan on the itinerary. */
export const pollAddsPlan = (kind: PollKind) => kind !== "dates";

/** What Start a poll saves. */
export interface PollInput {
  question: string;
  kind: PollKind;
  /**
   * YYYY-MM-DD, and which day of the trip that is, from 1. Without them it
   * puts no plan on the itinerary.
   */
  date?: string;
  day?: number;
  /** When the winning place is; others have none. */
  time?: string;
  category: PlanCategory;
  closesOn: string;
  options: {
    label: string;
    pricePerPerson?: number;
    offering?: OfferingRef;
  }[];
  autoAddWinner: boolean;
}

export const pollSchema = (trip: Trip) =>
  z
    .object({
      question: z
        .string()
        .trim()
        .min(3, "Ask the group a question")
        .max(120, "Keep it under 120 characters"),
      kind: z.enum(["places", "dates", "other"]),
      options: z.array(
        z.object({
          key: z.string(),
          label: z.string().trim(),
          price: z.string(),
          offering: z.custom<BrdrsOffering>().optional(),
        }),
      ),
      addWinner: z.boolean(),
      category: z.enum(PLAN_CATEGORIES),
      date: z.string(),
      time: z.string(),
      closesOn: z.iso.date({ error: "Choose when voting closes" }),
    })
    .transform((values, ctx): PollInput => {
      const issue = (path: keyof PollFormValues, message: string) =>
        ctx.addIssue({ code: "custom", path: [path], message });
      const places = values.kind === "places";
      const days = tripDays(trip);

      const filled = values.options.filter((o) => o.label);
      const labels = filled.map((o) =>
        values.kind === "dates" ? formatShortDate(o.label) : o.label,
      );
      const prices = filled.map((o) =>
        places && o.price && !o.offering ? parseAmount(o.price) : undefined,
      );
      if (filled.length < MIN_OPTIONS) {
        issue("options", `Add at least ${MIN_OPTIONS} options`);
      } else if (filled.length < values.options.length) {
        issue("options", "Fill in every option, or remove the empty ones");
      } else if (labels.some((l) => l.length > 60)) {
        issue("options", "Keep each option under 60 characters");
      } else if (
        new Set(labels.map((l) => l.toLowerCase())).size < labels.length
      ) {
        issue("options", "Two options are the same");
      } else if (prices.some((p) => Number.isNaN(p))) {
        issue("options", "Enter prices in numbers only");
      }

      // Polls that add a plan hold its place on the itinerary, which the
      // winner fills.
      const addsPlan = pollAddsPlan(values.kind);
      const date = addsPlan ? values.date : undefined;
      if (addsPlan && !days.includes(values.date)) {
        issue("date", "Choose a day of the trip");
      }
      if (places && !TIME.test(values.time)) issue("time", "Choose a time");

      const today = toISODate(startOfToday());
      if (values.closesOn < today) {
        issue("closesOn", "Choose today or a later date");
      } else if (date && values.closesOn > date) {
        issue(
          "closesOn",
          `Close voting by ${formatShortDate(date)}, the day it's for`,
        );
      }

      return {
        question: values.question,
        kind: values.kind,
        date,
        day: date ? days.indexOf(date) + 1 : undefined,
        time: places ? values.time : undefined,
        category: places ? values.category : "Other",
        closesOn: values.closesOn,
        options: labels.map((label, i) => {
          const offering = places ? filled[i].offering : undefined;
          return {
            label,
            pricePerPerson: prices[i],
            offering: offering && {
              offeringId: offering.offeringId,
              branchId: offering.branchId,
            },
          };
        }),
        autoAddWinner: values.addWinner,
      };
    });
