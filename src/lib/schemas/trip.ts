import { z } from "zod";
import { CURRENCIES, type Currency, type Trip } from "@/types/trip";
import { formatMoney, startOfToday, toISODate } from "@/lib/format";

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
  budgetPerPerson: string;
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
  budgetPerPerson: digits(trip.budgetPerPerson || null),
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

const tripFields = z.object({
  name: tripName,
  destination: z.string().trim().min(1, "Choose a destination"),
  startDate: z.iso.date({ error: "Choose a start date" }),
  endDate: z.iso.date({ error: "Choose an end date" }),
  coverImage: z
    .instanceof(File)
    .refine((file) => COVER_TYPES.includes(file.type), "Upload a PNG or JPG")
    .refine((file) => file.size <= MAX_COVER_BYTES, "Choose an image under 5MB")
    .nullable(),
  note: z.string().trim().max(1000, "Keep the note under 1,000 characters"),
  budgetPerPerson: wholeNumber("Enter a budget per person"),
  maxGroupSize: wholeNumber("Enter a group size").pipe(
    z
      .number()
      .min(2, "A group trip needs at least 2 people")
      .max(100, "Groups can have up to 100 people"),
  ),
  rsvpDeadline: z.iso.date({ error: "Choose an RSVP deadline" }),
  approvalThreshold: wholeNumber(
    "Enter an amount, or 0 to approve every booking",
  ),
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
const DATES_IN_ORDER = "The trip can't end before it starts";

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
function tripRules(currency: Currency, saved?: TripFormValues, people = 0) {
  const minBudget = currency === "NGN" ? 1_000 : 1;
  const changed = (key: keyof TripFormValues, value: string | number) =>
    !saved || saved[key] !== String(value);

  return (trip: TripFields, ctx: z.RefinementCtx) => {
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
      issue("rsvpDeadline", "Set the deadline on or before the start date");
    }
    if (trip.maxGroupSize < people) {
      issue(
        "maxGroupSize",
        `${people} people are on the trip already, counting anyone who declined`,
      );
    }
  };
}

/** What a trip needs to go live, with its amounts in `currency`. */
export const tripFormSchema = (currency: Currency) =>
  tripFields.superRefine(tripRules(currency));

/**
 * Changes to a live trip, with its amounts in `currency`. `saved` is what the
 * form started from, and `people` how many are on the trip.
 */
export const tripSettingsSchema = (
  currency: Currency,
  saved: TripFormValues,
  people: number,
) => tripFields.superRefine(tripRules(currency, saved, people));

export type TripFormOutput = z.output<ReturnType<typeof tripFormSchema>>;

/** A whole number, or null when it's left empty. */
const optionalNumber = z
  .string()
  .trim()
  .regex(/^\d*$/, "Enter numbers only")
  .transform((value) => (value ? Number(value) : null));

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
      .transform((value) => value || null),
    startDate: optionalDate("Choose a start date"),
    endDate: optionalDate("Choose an end date"),
    budgetPerPerson: optionalNumber,
    maxGroupSize: optionalNumber.pipe(
      z
        .number()
        .min(2, "A group trip needs at least 2 people")
        .max(100, "Groups can have up to 100 people")
        .nullable(),
    ),
    rsvpDeadline: optionalDate("Choose an RSVP deadline"),
    approvalThreshold: optionalNumber,
  })
  .refine(
    (trip) =>
      !trip.startDate || !trip.endDate || trip.endDate >= trip.startDate,
    { path: ["endDate"], message: DATES_IN_ORDER },
  );

export type TripDraftOutput = z.output<typeof tripDraftSchema>;
