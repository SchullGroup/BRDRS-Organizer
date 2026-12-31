import { z } from "zod";
import { formatShortDate } from "@/components/format";
import {
  formatMoney,
  parseAmount,
  sameAmount,
  shortName,
  startOfToday,
  toISODate,
} from "@/lib/format";
import { evenShares } from "@/lib/ledger";
import {
  CURRENCIES,
  type AnnouncementAudience,
  type ContributionMode,
  type Currency,
  type Trip,
} from "@/types/trip";

const minShare = (currency: Currency) => (currency === "NGN" ? 1_000 : 1);
const minSplit = (currency: Currency) => (currency === "NGN" ? 100 : 1);

/* ---------- Group wallet ---------- */

export interface InstallmentDraft {
  id: string;
  label: string;
  /** As typed, without grouping; the input adds it. */
  amount: string;
  dueDate: string;
}

export interface WalletFormValues {
  mode: ContributionMode;
  /** In custom mode, the share the schedule is written for. */
  perPerson: string;
  /** By member id; used in custom mode. */
  shares: Record<string, string>;
  /** Going members who must pay in. */
  required: string[];
  schedule: InstallmentDraft[];
  /** What a co-organizer can spend at once, digits only; empty for no limit. */
  spendLimit: string;
  autoCharge: boolean;
  autoReminders: boolean;
}

export interface MemberAmount {
  memberId: string;
  amount: number;
}

export interface WalletInput {
  mode: ContributionMode;
  perPerson: number;
  /** Everyone's share, in custom mode. */
  shares?: MemberAmount[];
  /** Everyone on the trip who must pay in, not only people going. */
  required: string[];
  schedule: { label: string; amount: number; dueDate: string }[];
  /** Null for no limit. Left out, it stays as it is. */
  coOrganizerSpendLimit?: number | null;
  autoCharge: boolean;
  /** Left out, it stays as it is. */
  autoChargePaused?: boolean;
  autoReminders: boolean;
}

/**
 * What a member pays in with custom shares. Only people going have their own
 * field; anyone else keeps their share or gets the standard one, so they owe
 * it if they decide to come.
 */
export const customShare = (
  member: Trip["members"][number],
  values: Pick<WalletFormValues, "perPerson" | "shares">,
) =>
  (member.rsvp === "going"
    ? parseAmount(values.shares[member.id] ?? "")
    : member.share) ?? parseAmount(values.perPerson);

/** Which installment rows are missing something, for highlighting them. */
export function installmentProblems(row: InstallmentDraft, trip: Trip) {
  return {
    label: !row.label.trim(),
    amount: !(parseAmount(row.amount) > 0),
    dueDate: !row.dueDate || (!!trip.startDate && row.dueDate > trip.startDate),
  };
}

export const walletSchema = (trip: Trip) => {
  const min = minShare(trip.currency);
  const money = (amount: number) => formatMoney(amount, trip.currency);
  return z
    .object({
      mode: z.enum(["same", "custom"]),
      perPerson: z.string(),
      shares: z.record(z.string(), z.string()),
      required: z.array(z.string()),
      schedule: z.array(
        z.object({
          id: z.string(),
          label: z.string(),
          amount: z.string(),
          dueDate: z.string(),
        }),
      ),
      spendLimit: z
        .string()
        .regex(/^\d*$/, "Enter numbers only")
        .refine(
          (value) => Number(value || 0) <= 1_000_000_000,
          "That’s more than the wallet can hold",
        ),
      autoCharge: z.boolean(),
      autoReminders: z.boolean(),
    })
    .superRefine((values, ctx) => {
      const issue = (path: string, message: string) =>
        ctx.addIssue({ code: "custom", path: [path], message });

      const perPerson = parseAmount(values.perPerson);
      if (!values.perPerson)
        issue("perPerson", "Enter how much each person pays");
      else if (!(perPerson >= min)) {
        issue("perPerson", `Enter at least ${money(min)}`);
      }

      if (!values.required.length) {
        issue("required", "Turn on at least one person who pays in");
      }

      if (values.mode === "custom") {
        const short = trip.members.find(
          (m) =>
            values.required.includes(m.id) &&
            !(parseAmount(values.shares[m.id] ?? "") >= min),
        );
        if (short) {
          issue(
            "shares",
            `Give ${shortName(short.name)} an amount of at least ${money(min)}`,
          );
        }
      }

      if (!values.schedule.length) {
        issue("schedule", "Add at least one instalment");
        return;
      }
      for (const [index, row] of values.schedule.entries()) {
        const problems = installmentProblems(row, trip);
        const n = index + 1;
        if (problems.label) return issue("schedule", `Name instalment ${n}`);
        if (problems.amount) {
          return issue("schedule", `Enter an amount for instalment ${n}`);
        }
        if (!row.dueDate) {
          return issue("schedule", `Choose a due date for instalment ${n}`);
        }
        if (problems.dueDate && trip.startDate) {
          return issue(
            "schedule",
            `Instalment ${n} is due after the trip starts on ${formatShortDate(trip.startDate)}`,
          );
        }
      }
      const total = values.schedule.reduce(
        (sum, row) => sum + parseAmount(row.amount),
        0,
      );
      if (perPerson >= min && !sameAmount(total, perPerson)) {
        issue(
          "schedule",
          `The instalments add up to ${money(total)}. Make them ${money(perPerson)}.`,
        );
      }
    })
    .transform((values): WalletInput => ({
      mode: values.mode,
      perPerson: parseAmount(values.perPerson),
      // People going, and anyone undecided who already has their own share:
      // the rest get the standard share if they come.
      shares:
        values.mode === "custom"
          ? trip.members
              .filter(
                (m) =>
                  m.rsvp === "going" ||
                  (m.rsvp !== "declined" && m.share !== undefined),
              )
              .map((m) => ({
                memberId: m.id,
                // Excused people can have theirs left empty.
                amount: customShare(m, values) || 0,
              }))
          : undefined,
      // The form only asks about people going, the organizer included;
      // anyone else keeps what they had.
      required: trip.members
        .filter((m) =>
          m.rsvp === "going" ? values.required.includes(m.id) : !m.exempt,
        )
        .map((m) => m.id),
      schedule: [...values.schedule]
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .map((row) => ({
          label: row.label.trim(),
          amount: parseAmount(row.amount),
          dueDate: row.dueDate,
        })),
      // Only the organizer sets limits for co-organizers.
      coOrganizerSpendLimit:
        trip.myRole === "organizer"
          ? values.spendLimit
            ? Number(values.spendLimit)
            : null
          : undefined,
      autoCharge: values.autoCharge,
      autoReminders: values.autoReminders,
    }));
};

/* ---------- New split ---------- */

export const WALLET_PAYER = "wallet";

export interface SplitFormValues {
  title: string;
  amount: string;
  /** A member id, or WALLET_PAYER. */
  paidBy: string;
  method: "even" | "custom";
  memberIds: string[];
  /** By member id; used for custom splits. */
  custom: Record<string, string>;
  /** YYYY-MM-DD, today or earlier. */
  spentOn: string;
  receipt: File | null;
}

export interface SplitInput {
  title: string;
  amount: number;
  /** A member id; null when the group wallet paid. */
  paidBy: string | null;
  method: "even" | "custom";
  /** Everyone in it. The backend works out the amounts of an even split. */
  shares: MemberAmount[];
  /** YYYY-MM-DD. */
  spentOn: string;
  /** The receipt's private file key, once it's uploaded. */
  receiptKey?: string;
}

/** A custom split leaves out anyone whose part is nothing. */
function splitShares(
  amount: number,
  { method, memberIds, custom }: Omit<SplitFormValues, "amount">,
): MemberAmount[] {
  if (method === "even") {
    const amounts = evenShares(amount, memberIds.length);
    return memberIds.map((memberId, i) => ({ memberId, amount: amounts[i] }));
  }
  return memberIds
    .map((memberId) => ({
      memberId,
      amount: parseAmount(custom[memberId] ?? "") || 0,
    }))
    .filter((share) => share.amount > 0);
}

export const splitSchema = (trip: Trip) => {
  const min = minSplit(trip.currency);
  const money = (amount: number) => formatMoney(amount, trip.currency);
  return z
    .object({
      title: z
        .string()
        .trim()
        .min(2, "Say what it was for, like “Dinner at Nok”")
        .max(60, "Keep it under 60 characters"),
      amount: z
        .string()
        .min(1, "Enter what it cost")
        .transform(parseAmount)
        .pipe(
          z
            .number({ error: "Enter numbers only" })
            .min(min, `Enter at least ${money(min)}`),
        ),
      paidBy: z.string().min(1, "Choose who paid"),
      method: z.enum(["even", "custom"]),
      memberIds: z.array(z.string()).min(1, "Choose who’s splitting it"),
      custom: z.record(z.string(), z.string()),
      spentOn: z
        .string()
        .min(1, "Choose the day it was spent")
        .refine(
          (day) => day <= toISODate(startOfToday()),
          "Choose today or earlier",
        ),
      receipt: receiptSchema,
    })
    .superRefine((values, ctx) => {
      const issue = (path: string, message: string) =>
        ctx.addIssue({ code: "custom", path: [path], message });

      const shares = splitShares(values.amount, values);
      if (
        values.paidBy !== WALLET_PAYER &&
        shares.length === 1 &&
        shares[0].memberId === values.paidBy
      ) {
        issue("memberIds", "Add someone besides the person who paid");
      }
      if (values.paidBy === WALLET_PAYER) {
        if (!trip.wallet) issue("paidBy", "Set up the group wallet first");
        else if (values.amount > trip.walletBalance) {
          issue(
            "paidBy",
            `The wallet has ${money(trip.walletBalance)}. Choose who paid instead.`,
          );
        }
      }
      if (values.method === "custom") {
        const assigned = shares.reduce((sum, s) => sum + s.amount, 0);
        if (!sameAmount(assigned, values.amount)) {
          issue(
            "custom",
            assigned < values.amount
              ? `${money(values.amount - assigned)} still to share`
              : `That’s ${money(assigned - values.amount)} more than the total`,
          );
        }
      }
    })
    .transform((values): SplitInput => ({
      title: values.title,
      amount: values.amount,
      paidBy: values.paidBy === WALLET_PAYER ? null : values.paidBy,
      method: values.method,
      shares: splitShares(values.amount, values),
      spentOn: values.spentOn,
    }));
};

/* ---------- Paying from your BRDRS Wallet ---------- */

/** Shown instead of a payment form to someone who hasn't set a PIN. */
export const NO_PIN_MESSAGE =
  "You need a transaction PIN to pay from your BRDRS Wallet. Set one in the BRDRS app, then sign in here again.";

/** The PIN that payments from a BRDRS Wallet need. */
export const pinSchema = z
  .string()
  .min(1, "Enter your transaction PIN")
  .regex(/^\d{4,6}$/, "Your transaction PIN is 4 to 6 digits");

export interface PayInFormValues {
  amount: string;
  /** Which of your BRDRS Wallets pays. */
  currency: Currency;
  pin: string;
}

export interface PayInInput {
  /** In the trip's currency. */
  amount: number;
  currency: Currency;
  pin: string;
}

/** `owes` is what's left of your share; paying in more isn't offered. */
export const payInSchema = (trip: Trip, owes: number) => {
  const money = (amount: number) => formatMoney(amount, trip.currency);
  return z
    .object({
      amount: z
        .string()
        .min(1, "Enter how much to pay in")
        .transform(parseAmount)
        .pipe(
          z
            .number({ error: "Enter numbers only" })
            .positive("Enter an amount above 0")
            .refine((amount) => amount <= owes || sameAmount(amount, owes), {
              message: `You have ${money(owes)} left to pay`,
            }),
        ),
      currency: z
        .enum(CURRENCIES)
        .refine((currency) => trip.currencies.includes(currency), {
          message: "This trip doesn’t take that currency",
        }),
      pin: pinSchema,
    })
    .transform((values): PayInInput => values);
};

/* ---------- Spending from the group wallet ---------- */

/** Receipts can be photos or PDFs. */
export const RECEIPT_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.heic";
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;

const receiptSchema = z
  .instanceof(File)
  .nullable()
  .refine((file) => !file || file.size <= RECEIPT_MAX_BYTES, {
    message: "Receipts must be 10 MB or less",
  });

/* ---------- Fixing a split ---------- */

export interface SplitEditValues {
  title: string;
  /** YYYY-MM-DD, today or earlier. */
  spentOn: string;
  /** A new receipt, replacing any there is. */
  receipt: File | null;
  /** Take the current receipt off. */
  removeReceipt: boolean;
}

/** What can change once a split is made: amounts and people can't. */
export const splitEditSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Say what it was for, like “Dinner at Nok”")
      .max(60, "Keep it under 60 characters"),
    spentOn: z
      .string()
      .min(1, "Choose the day it was spent")
      .refine(
        (day) => day <= toISODate(startOfToday()),
        "Choose today or earlier",
      ),
    receipt: receiptSchema,
    removeReceipt: z.boolean(),
  })
  .transform(({ receipt, removeReceipt, ...rest }) => ({
    ...rest,
    receipt: receipt ?? (removeReceipt ? null : undefined),
  }));

export interface SpendFormValues {
  description: string;
  amount: string;
  receipt: File | null;
}

export interface SpendInput {
  description: string;
  amount: number;
  /** The receipt's private file key, once it's uploaded. */
  receiptKey?: string;
}

/**
 * Why you can't take this much out of the wallet, or null when you can.
 * The same rules as the backend's: co-organizers are held to the spending
 * limit and the approval threshold, when they're set. 0 is set: it means
 * they can't spend anything, or that the organizer approves everything.
 */
export function spendProblem(trip: Trip, amount: number) {
  const money = (value: number) => formatMoney(value, trip.currency);
  if (amount > trip.walletBalance && !sameAmount(amount, trip.walletBalance)) {
    return `The wallet has ${money(trip.walletBalance)} available`;
  }
  if (trip.myRole === "organizer") return null;
  const limit = trip.wallet?.coOrganizerSpendLimit ?? null;
  if (limit !== null && amount > limit) {
    return limit
      ? `Co-organisers can spend up to ${money(limit)}. Ask the organiser to record this.`
      : "Co-organisers can’t spend from the wallet on this trip. Ask the organiser to record this.";
  }
  if (trip.approvalThreshold !== null && amount > trip.approvalThreshold) {
    return trip.approvalThreshold
      ? `Anything over ${money(trip.approvalThreshold)} needs the organiser. Ask them to record this.`
      : "The organiser approves every spend on this trip. Ask them to record this.";
  }
  return null;
}

export const spendSchema = (trip: Trip) => {
  const min = minSplit(trip.currency);
  const money = (amount: number) => formatMoney(amount, trip.currency);
  return z
    .object({
      description: z
        .string()
        .trim()
        .min(2, "Say what it was for, like “Eko Hotels deposit”")
        .max(120, "Keep it under 120 characters"),
      amount: z
        .string()
        .min(1, "Enter what it cost")
        .transform(parseAmount)
        .pipe(
          z
            .number({ error: "Enter numbers only" })
            .min(min, `Enter at least ${money(min)}`),
        ),
      receipt: receiptSchema,
    })
    .superRefine((values, ctx) => {
      const problem = spendProblem(trip, values.amount);
      if (problem) {
        ctx.addIssue({ code: "custom", path: ["amount"], message: problem });
      }
    });
};

/* ---------- Announcement ---------- */

export interface AnnouncementValues {
  audience: AnnouncementAudience;
  text: string;
  pin: boolean;
}

export const announcementSchema = (recipients: number) =>
  z
    .object({
      audience: z.enum(["everyone", "going", "unpaid"]),
      text: z
        .string()
        .trim()
        .min(1, "Write the update first")
        .max(500, "Keep it under 500 characters"),
      pin: z.boolean(),
    })
    .refine(() => recipients > 0, {
      path: ["audience"],
      message: "No one is in this group right now",
    });
