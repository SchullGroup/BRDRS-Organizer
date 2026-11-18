import { z } from "zod";
import { CURRENCIES, type Currency } from "@/types/trip";
import { startOfToday, toISODate } from "@/lib/format";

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
  budgetPerPerson: wholeNumber("Enter a budget per person").pipe(
    z.number().min(1_000, "Enter at least ₦1,000"),
  ),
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

export const tripFormSchema = tripFields.superRefine((trip, ctx) => {
  const today = toISODate(startOfToday());
  if (trip.startDate < today) {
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
      message: "The trip can't end before it starts",
    });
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

export type TripFormOutput = z.output<typeof tripFormSchema>;

/** A draft only needs a name; everything else can come later. */
export const tripDraftSchema = z.object({ name: tripName });
