import { z } from "zod";
import { CURRENCIES, type Currency, type Trip } from "@/types/trip";
import {
  formatMoney,
  parseISODate,
  startOfToday,
  toISODate,
} from "@/lib/format";

export const MAX_COVER_BYTES = 5 * 1024 * 1024;
export const COVER_TYPES = ["image/png", "image/jpeg"];

/** What the create-trip form holds while it's being filled in. */
export interface TripFormValues {
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  coverImage: File | null;
  note: string;
  /** Digits only; the inputs show them grouped. */
  /** What every amount on the trip is in. */
  currency: Currency;
  budgetPerPerson: string;
  /** What holds a place, out of the budget; empty to pay all at once. */
  deposit: string;
  /** Whether it goes back to someone who pulls out before the rest is due. */
  depositBack: boolean;
  maxGroupSize: string;
  rsvpDeadline: string;
  approvalThreshold: string;
  currencies: Currency[];
  approveJoinRequests: boolean;
  coOrganizersEditMoney: boolean;
  trustedContacts: boolean;
}

const digits = (amount: number | null) =>
  amount === null ? "" : String(amount);

/** The form filled in from a saved trip. */
export const tripFormValues = (trip: Trip): TripFormValues => ({
  name: trip.name,
  destination: trip.destination ?? "",
  startDate: trip.startDate ?? "",
  endDate: trip.endDate ?? "",
  coverImage: null,
  note: trip.note,
  currency: trip.currency,
  budgetPerPerson: digits(trip.budgetPerPerson || null),
  deposit: digits(trip.deposit),
  depositBack: trip.depositBack ?? true,
  maxGroupSize: digits(trip.maxGroupSize),
  rsvpDeadline: trip.rsvpDeadline ?? "",
  approvalThreshold: digits(trip.approvalThreshold),
  currencies: trip.currencies,
  approveJoinRequests: trip.approveJoinRequests,
  coOrganizersEditMoney: trip.coOrganizersEditMoney,
  trustedContacts: trip.trustedContacts,
});

/** Whether two fillings of the form say the same, cover image aside. */
export const sameTripValues = (a: TripFormValues, b: TripFormValues) => {
  const comparable = (values: TripFormValues) => ({
    ...values,
    coverImage: null,
    note: values.note.trim(),
    currencies: [...values.currencies].sort(),
  });
  return JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));
};

const wholeNumber = (required: string) =>
  z
    .string()
    .trim()
    .min(1, required)
    .regex(/^\d+$/, "Enter numbers only")
    .transform(Number);

const tripName = z
  .string()
  .trim()
  .min(3, "Give the trip a name of at least 3 characters")
  .max(80, "Keep the name under 80 characters");

/** A whole number, or null when it's left empty. */
const optionalNumber = z
  .string()
  .trim()
  .regex(/^\d*$/, "Enter numbers only")
  .transform((value) => (value ? Number(value) : null));

const tripFields = z.object({
  name: tripName,
  destination: z
    .string()
    .trim()
    .min(2, "Say where you’re going")
    .max(80, "Keep it under 80 characters")
    .transform((value) => value.replace(/\s+/g, " ")),
  startDate: z.iso.date({ error: "Choose the first day" }),
  endDate: z.iso.date({ error: "Choose the last day" }),
  coverImage: z
    .instanceof(File)
    .refine((file) => COVER_TYPES.includes(file.type), "Upload a PNG or JPG")
    .refine((file) => file.size <= MAX_COVER_BYTES, "Choose a photo under 5 MB")
    .nullable(),
  note: z.string().trim().max(1000, "Keep the note under 1,000 characters"),
  currency: z.enum(CURRENCIES),
  budgetPerPerson: wholeNumber("Enter how much each person pays"),
  deposit: optionalNumber,
  depositBack: z.boolean(),
  maxGroupSize: wholeNumber("Enter how many people can come").pipe(
    z
      .number()
      .min(2, "A group trip needs at least 2 people")
      .max(100, "Groups can have up to 100 people"),
  ),
  rsvpDeadline: z.iso.date({ error: "Choose the last day to answer" }),
  approvalThreshold: optionalNumber,
  currencies: z
    .array(z.enum(CURRENCIES))
    .min(1, "Choose at least one currency"),
  approveJoinRequests: z.boolean(),
  coOrganizersEditMoney: z.boolean(),
  trustedContacts: z.boolean(),
});

/**
 * A string, not a shared options object: Zod's refine() rewrites the object
 * it's given, and the message would be lost to every other schema using it.
 */
const DATES_IN_ORDER = "The trip can’t end before it starts";

/** The form's first step: what the trip is, before its money and rules. */
export const tripDetailsSchema = tripFields
  .pick({
    name: true,
    destination: true,
    startDate: true,
    endDate: true,
    coverImage: true,
    note: true,
  })
  .superRefine((trip, ctx) => {
    if (trip.startDate < toISODate(startOfToday())) {
      ctx.addIssue({
        code: "custom",
        path: ["startDate"],
        message: "Choose today or a later date",
      });
    }
    if (trip.endDate < trip.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: DATES_IN_ORDER,
      });
    }
  });

type TripFields = z.output<typeof tripFields>;

/**
 * The rules a whole trip follows. With `saved`, for a trip that's already
 * live, a date or budget that hasn't changed is let be, even if it's in the
 * past or below today's minimum, and the group can't be made smaller than the
 * `people` already on it.
 */
function tripRules(saved?: TripFormValues, people = 0) {
  const changed = (key: keyof TripFormValues, value: string | number) =>
    !saved || saved[key] !== String(value);

  return (trip: TripFields, ctx: z.RefinementCtx) => {
    const { currency } = trip,
      minBudget = currency === "NGN" ? 1_000 : 1;
    const issue = (path: keyof TripFields, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    const today = toISODate(startOfToday());

    if (
      changed("budgetPerPerson", trip.budgetPerPerson) &&
      trip.budgetPerPerson < minBudget
    ) {
      issue(
        "budgetPerPerson",
        `Enter at least ${formatMoney(minBudget, currency)}`,
      );
    }
    if (trip.deposit !== null && trip.deposit > trip.budgetPerPerson) {
      issue(
        "deposit",
        `That’s more than the ${formatMoney(trip.budgetPerPerson, currency)} each person pays`,
      );
    }
    if (changed("startDate", trip.startDate) && trip.startDate < today) {
      issue("startDate", "Choose today or a later date");
    }
    if (trip.endDate < trip.startDate) {
      issue("endDate", DATES_IN_ORDER);
    }
    if (
      changed("rsvpDeadline", trip.rsvpDeadline) &&
      trip.rsvpDeadline < today
    ) {
      issue("rsvpDeadline", "Choose today or a later date");
    } else if (trip.rsvpDeadline > trip.startDate) {
      issue("rsvpDeadline", "Choose a day before you all set off");
    }
    if (trip.maxGroupSize < people) {
      issue(
        "maxGroupSize",
        `${people} people are on the trip already, counting anyone who declined`,
      );
    }
  };
}

/** What a trip needs to go live. */
export const tripFormSchema = tripFields.superRefine(tripRules());

/**
 * Changes to a live trip. `saved` is what the form started from, and `people`
 * how many are on the trip.
 */
export const tripSettingsSchema = (saved: TripFormValues, people: number) =>
  tripFields.superRefine(tripRules(saved, people));

export type TripFormOutput = z.output<typeof tripFormSchema>;

/** A date, or null when it's left empty. */
const optionalDate = (error: string) =>
  z
    .union([z.literal(""), z.iso.date()], { error })
    .transform((value) => value || null);

/**
 * A draft only needs a name. The rest can come later, but has to be valid if
 * it's there; publishing needs the destination and both dates.
 */
export const tripDraftSchema = tripFields
  .extend({
    destination: z
      .string()
      .trim()
      .max(80, "Keep it under 80 characters")
      .transform((value) => value || null),
    startDate: optionalDate("Choose the first day"),
    endDate: optionalDate("Choose the last day"),
    budgetPerPerson: optionalNumber,
    maxGroupSize: optionalNumber.pipe(
      z
        .number()
        .min(2, "A group trip needs at least 2 people")
        .max(100, "Groups can have up to 100 people")
        .nullable(),
    ),
    rsvpDeadline: optionalDate("Choose the last day to answer"),
  })
  .refine(
    (trip) =>
      !trip.startDate || !trip.endDate || trip.endDate >= trip.startDate,
    { path: ["endDate"], message: DATES_IN_ORDER },
  );

export type TripDraftOutput = z.output<typeof tripDraftSchema>;

export interface DepositPart {
  label: string;
  amount: number;
  /** YYYY-MM-DD */
  dueDate: string;
}
/**
 * When people pay, from the deposit: it's due with their answer, and the rest
 * two weeks before you set off. Null without a deposit, or until there's
 * enough to go on.
 */
export function depositSchedule(trip: {
  budgetPerPerson: number | null;
  deposit: number | null;
  rsvpDeadline: string | null;
  startDate: string | null;
}): DepositPart[] | null {
  const { budgetPerPerson: each, deposit, rsvpDeadline, startDate } = trip;
  if (!each || !deposit || deposit > each || !rsvpDeadline || !startDate)
    return null;
  if (deposit === each)
    return [{ label: "Full payment", amount: each, dueDate: rsvpDeadline }];
  const last = parseISODate(startDate);
  last.setDate(last.getDate() - 14);
  const twoWeeksBefore = toISODate(last);
  return [
    { label: "Deposit", amount: deposit, dueDate: rsvpDeadline },
    {
      label: "The rest",
      amount: each - deposit,
      dueDate: twoWeeksBefore > rsvpDeadline ? twoWeeksBefore : startDate,
    },
  ];
}
