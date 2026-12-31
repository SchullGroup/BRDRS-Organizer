import { z } from "zod";
import { CURRENCIES, type Currency, type Trip } from "@/types/trip";
import { formatShortDate } from "@/components/format";
import {
  formatMoney,
  parseAmount,
  parseISODate,
  sameAmount,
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
  /** What people pay to join, out of the budget; empty to pay all at once. */
  deposit: string;
  /** The last day to pay it. */
  depositDue: string;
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

export interface Deposit {
  amount: number;
  /** YYYY-MM-DD */
  due: string | null;
}

/** The wallet's payments, soonest first. */
const payments = (trip: Trip) =>
  [...trip.paymentSchedule].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

/**
 * What people pay to join, and by when. There's one answer wherever it's
 * asked: once the group wallet is on it's the first of its payments, and
 * before that it's what the trip says, due with their answer unless it has a
 * date of its own. A single payment is the whole share, not a deposit.
 */
export function depositOf(trip: Trip): Deposit | null {
  if (trip.wallet) {
    const [first, next] = payments(trip);
    return first && next ? { amount: first.amount, due: first.dueDate } : null;
  }
  return trip.deposit
    ? { amount: trip.deposit, due: trip.depositDue ?? trip.rsvpDeadline }
    : null;
}

/** The wallet's payments once the deposit is this, null for none. */
export function withDeposit(
  trip: Trip,
  deposit: Deposit | null,
): DepositPart[] {
  const cents = (n: number) => Math.round(n * 100) / 100,
    rows = payments(trip).map(({ label, amount, dueDate }) => ({
      label,
      amount,
      dueDate,
    })),
    now = depositOf(trip);
  if (!deposit) {
    if (!now) return rows;
    const [first, next, ...rest] = rows;
    return [
      {
        ...next,
        label: rest.length ? next.label : "Full payment",
        amount: cents(first.amount + next.amount),
      },
      ...rest,
    ];
  }
  const whole = rows[0] ?? {
      amount: trip.budgetPerPerson,
      dueDate: trip.startDate ?? "",
    },
    row = {
      label: now ? rows[0].label : "Deposit",
      amount: deposit.amount,
      dueDate: deposit.due ?? whole.dueDate,
    };
  if (!now) {
    return [
      row,
      {
        label: "The rest",
        amount: cents(whole.amount - deposit.amount),
        dueDate: whole.dueDate,
      },
    ];
  }
  // What it goes up or down by comes off the last payment.
  return [row, ...rows.slice(1)].map((r, i, all) =>
    i === all.length - 1
      ? { ...r, amount: cents(r.amount + now.amount - deposit.amount) }
      : r,
  );
}

/**
 * The wallet's payments once a trip is saved with these amounts. A draft still
 * on the usual plan follows its new dates; otherwise the dates stay as they
 * are, and the last payment takes the difference.
 */
export function paymentsAfter(trip: Trip, input: DepositTerms): DepositPart[] {
  const cents = (n: number) => Math.round(n * 100) / 100,
    rows = payments(trip).map(({ label, amount, dueDate }) => ({
      label,
      amount,
      dueDate,
    })),
    now = depositOf(trip),
    next = input.deposit
      ? { amount: input.deposit, due: input.depositDue ?? null }
      : null,
    usual = depositSchedule(input);
  const untouched = depositSchedule({
    ...trip,
    deposit: now?.amount ?? null,
    depositDue: now?.due,
  });
  if (
    trip.status === "draft" &&
    usual &&
    JSON.stringify(rows) === JSON.stringify(untouched)
  )
    return usual;
  const moved =
      now?.amount !== next?.amount ||
      (now?.due ?? null) !== (next?.due ?? null),
    list = moved ? withDeposit(trip, next) : rows,
    last = list.at(-1);
  if (!last || !input.budgetPerPerson) return list;
  const rest = cents(
    input.budgetPerPerson -
      list.slice(0, -1).reduce((sum, r) => sum + r.amount, 0),
  );
  return rest > 0
    ? [...list.slice(0, -1), { ...last, amount: rest }]
    : (usual ?? list);
}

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
  deposit: digits(depositOf(trip)?.amount ?? null),
  depositDue: depositOf(trip)?.due ?? "",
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

/** Money that can have pence, or null when it's left empty or 0. */
const optionalAmount = z
  .string()
  .trim()
  .regex(/^(\d+\.?\d{0,2}|\.\d{1,2})?$/, "Enter numbers only")
  .transform((value) => parseAmount(value) || null);

/** A date, or null when it's left empty. */
const optionalDate = (error: string) =>
  z
    .union([z.literal(""), z.iso.date()], { error })
    .transform((value) => value || null);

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
  deposit: optionalAmount,
  depositDue: optionalDate("Choose the last day to pay the deposit"),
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
 * people already on it.
 */
function tripRules(saved?: TripFormValues, live?: Trip) {
  const people = live?.members.length ?? 0;
  const changed = (key: keyof TripFormValues, value: string | number) =>
    !saved || saved[key] !== String(value);

  /** The payment the deposit has to come before, and what's fixed between it and the last. */
  const schedule = live?.wallet ? payments(live) : [],
    later = live && depositOf(live) ? schedule.slice(1) : schedule,
    fixed = later.slice(0, -1).reduce((sum, p) => sum + p.amount, 0);

  const depositProblem = (
    trip: TripFields,
    deposit: number,
    today: string,
  ): [keyof TripFields, string] | null => {
    const each = trip.budgetPerPerson,
      money = (n: number) => formatMoney(n, trip.currency),
      due = trip.depositDue;
    if (deposit > each && !sameAmount(deposit, each))
      return [
        "deposit",
        `That’s more than the ${money(each)} each person pays`,
      ];
    if (sameAmount(deposit, each))
      return [
        "deposit",
        "That’s the whole share. Make it smaller, or leave it empty for no deposit",
      ];
    if (fixed && deposit + fixed >= each)
      return [
        "deposit",
        `The payments after it already come to ${money(fixed)}. Change those in the group wallet first`,
      ];
    if (!due) return ["depositDue", "Choose the last day to pay the deposit"];
    if (!changed("depositDue", due)) {
      // Asking for more by a day that's gone would make everyone late at once.
      return due < today && deposit > Number(saved?.deposit)
        ? ["depositDue", "That day has passed. Choose a new one"]
        : null;
    }
    if (due < today) return ["depositDue", "Choose today or a later date"];
    if (due >= trip.startDate)
      return ["depositDue", "Choose a day before you all set off"];
    if (later[0] && due >= later[0].dueDate)
      return [
        "depositDue",
        `Choose a day before the next payment, which is due ${formatShortDate(later[0].dueDate)}`,
      ];
    return null;
  };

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
    const wrong = trip.deposit && depositProblem(trip, trip.deposit, today);
    if (wrong) issue(...wrong);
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
 * Changes to a live trip. `saved` is what the form started from.
 */
export const tripSettingsSchema = (saved: TripFormValues, trip: Trip) =>
  tripFields.superRefine(tripRules(saved, trip));

export type TripFormOutput = z.output<typeof tripFormSchema>;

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
export interface DepositTerms {
  budgetPerPerson: number | null;
  deposit: number | null;
  depositDue?: string | null;
  rsvpDeadline: string | null;
  startDate: string | null;
}
/**
 * When people pay, from the deposit: it's due by its own deadline, or with
 * their answer if it has none, and the rest two weeks before you set off.
 * Null without a deposit, or until there's enough to go on.
 */
export function depositSchedule(trip: DepositTerms): DepositPart[] | null {
  const { budgetPerPerson: each, deposit, startDate } = trip,
    due = trip.depositDue ?? trip.rsvpDeadline;
  if (!each || !deposit || deposit >= each || !due || !startDate) return null;
  const last = parseISODate(startDate);
  last.setDate(last.getDate() - 14);
  const twoWeeksBefore = toISODate(last);
  return [
    { label: "Deposit", amount: deposit, dueDate: due },
    {
      label: "The rest",
      amount: Math.round((each - deposit) * 100) / 100,
      dueDate: twoWeeksBefore > due ? twoWeeksBefore : startDate,
    },
  ];
}
