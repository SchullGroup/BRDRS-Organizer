import { z } from "zod";
import { CURRENCIES, type Currency } from "@/types/trip";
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

const datesInOrder = {
  path: ["endDate"],
  message: "The trip can't end before it starts",
};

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
      ctx.addIssue({ code: "custom", ...datesInOrder });
    }
  });

/** What a trip needs to go live, with its amounts in `currency`. */
export const tripFormSchema = (currency: Currency) => {
  const minBudget = currency === "NGN" ? 1_000 : 1;
  return tripFields.superRefine((trip, ctx) => {
    if (trip.budgetPerPerson < minBudget) {
      ctx.addIssue({
        code: "custom",
        path: ["budgetPerPerson"],
        message: `Enter at least ${formatMoney(minBudget, currency)}`,
      });
    }
    const today = toISODate(startOfToday());
    if (trip.startDate < today) {
      ctx.addIssue({
        code: "custom",
        path: ["startDate"],
        message: "Choose today or a later date",
      });
    }
    if (trip.endDate < trip.startDate) {
      ctx.addIssue({ code: "custom", ...datesInOrder });
    }
    if (trip.rsvpDeadline < today) {
      ctx.addIssue({
        code: "custom",
        path: ["rsvpDeadline"],
        message: "Choose today or a later date",
      });
    } else if (trip.rsvpDeadline > trip.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["rsvpDeadline"],
        message: "Set the deadline on or before the start date",
      });
    }
  });
};

export type TripFormOutput = z.output<ReturnType<typeof tripFormSchema>>;

/** A whole number, or null when it's left empty. */
const optionalNumber = z
  .string()
  .trim()
  .regex(/^\d*$/, "Enter numbers only")
  .transform((value) => (value ? Number(value) : null));

/**
 * A draft needs the name, destination and dates, as the backend can't save it
 * without them. The rest can come later, but has to be valid if it's there.
 */
export const tripDraftSchema = tripFields
  .extend({
    budgetPerPerson: optionalNumber,
    maxGroupSize: optionalNumber.pipe(
      z
        .number()
        .min(2, "A group trip needs at least 2 people")
        .max(100, "Groups can have up to 100 people")
        .nullable(),
    ),
    rsvpDeadline: z
      .union([z.literal(""), z.iso.date()], {
        error: "Choose an RSVP deadline",
      })
      .transform((value) => value || null),
    approvalThreshold: optionalNumber,
  })
  .refine((trip) => trip.endDate >= trip.startDate, datesInOrder);

export type TripDraftOutput = z.output<typeof tripDraftSchema>;
