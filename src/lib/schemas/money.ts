import { z } from "zod";
import { formatNaira, formatShortDate, shortName } from "@/lib/format";
import type {
  AnnouncementAudience,
  ContributionMode,
  Installment,
  Trip,
} from "@/types/trip";

const MIN_SHARE = 1_000;

const digits = (value: string) => (/^\d+$/.test(value) ? Number(value) : NaN);

/* ---------- Group wallet ---------- */

export interface InstallmentDraft {
  id: string;
  label: string;
  /** Digits only; the input shows them grouped. */
  amount: string;
  dueDate: string;
}

export interface WalletFormValues {
  mode: ContributionMode;
  /** Digits only. In custom mode, the share the schedule is written for. */
  perPerson: string;
  /** Digits only, by member id; used in custom mode. */
  shares: Record<string, string>;
  /** Going members who must pay in. */
  required: string[];
  schedule: InstallmentDraft[];
  autoCharge: boolean;
  autoRemind: boolean;
}

export interface WalletInput {
  mode: ContributionMode;
  perPerson: number;
  shares: Record<string, number>;
  required: string[];
  schedule: Installment[];
  autoCharge: boolean;
  autoRemind: boolean;
}

/** Which installment rows are missing something, for highlighting them. */
export function installmentProblems(row: InstallmentDraft, trip: Trip) {
  return {
    label: !row.label.trim(),
    amount: !(digits(row.amount) > 0),
    dueDate: !row.dueDate || (!!trip.startDate && row.dueDate > trip.startDate),
  };
}

export const walletSchema = (trip: Trip) =>
  z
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
      autoCharge: z.boolean(),
      autoRemind: z.boolean(),
    })
    .superRefine((values, ctx) => {
      const issue = (path: string, message: string) =>
        ctx.addIssue({ code: "custom", path: [path], message });

      const perPerson = digits(values.perPerson);
      if (!values.perPerson)
        issue("perPerson", "Enter how much each person pays");
      else if (!(perPerson >= MIN_SHARE)) {
        issue("perPerson", `Enter at least ${formatNaira(MIN_SHARE)}`);
      }

      if (!values.required.length) {
        issue("required", "Turn on at least one person who pays in");
      }

      if (values.mode === "custom") {
        const short = trip.members.find(
          (m) =>
            values.required.includes(m.id) &&
            !(digits(values.shares[m.id] ?? "") >= MIN_SHARE),
        );
        if (short) {
          issue(
            "shares",
            `Give ${shortName(short.name)} an amount of at least ${formatNaira(MIN_SHARE)}`,
          );
        }
      }

      if (!values.schedule.length) {
        issue("schedule", "Add at least one installment");
        return;
      }
      for (const [index, row] of values.schedule.entries()) {
        const problems = installmentProblems(row, trip);
        const n = index + 1;
        if (problems.label) return issue("schedule", `Name installment ${n}`);
        if (problems.amount) {
          return issue("schedule", `Enter an amount for installment ${n}`);
        }
        if (!row.dueDate) {
          return issue("schedule", `Choose a due date for installment ${n}`);
        }
        if (problems.dueDate && trip.startDate) {
          return issue(
            "schedule",
            `Installment ${n} is due after the trip starts on ${formatShortDate(trip.startDate)}`,
          );
        }
      }
      const total = values.schedule.reduce(
        (sum, row) => sum + digits(row.amount),
        0,
      );
      if (perPerson >= MIN_SHARE && total !== perPerson) {
        issue(
          "schedule",
          `The installments add up to ${formatNaira(total)}. Make them ${formatNaira(perPerson)}.`,
        );
      }
    })
    .transform((values): WalletInput => ({
      mode: values.mode,
      perPerson: digits(values.perPerson),
      shares: Object.fromEntries(
        Object.entries(values.shares)
          .filter(([, v]) => /^\d+$/.test(v))
          .map(([id, v]) => [id, Number(v)]),
      ),
      required: values.required,
      schedule: [...values.schedule]
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .map((row) => ({
          id: row.id,
          label: row.label.trim(),
          amount: digits(row.amount),
          dueDate: row.dueDate,
        })),
      autoCharge: values.autoCharge,
      autoRemind: values.autoRemind,
    }));

/* ---------- New split ---------- */

export const WALLET_PAYER = "wallet";

export interface SplitFormValues {
  title: string;
  /** Digits only. */
  amount: string;
  /** A member id, or WALLET_PAYER. */
  paidBy: string;
  date: string;
  method: "even" | "custom";
  memberIds: string[];
  /** Digits only, by member id; used for custom splits. */
  custom: Record<string, string>;
}

export interface SplitInput {
  title: string;
  amount: number;
  paidBy: string;
  date: string;
  method: "even" | "custom";
  memberIds: string[];
  custom: Record<string, number>;
}

export const splitSchema = (trip: Trip) =>
  z
    .object({
      title: z
        .string()
        .trim()
        .min(2, "Say what it was for, like “Dinner at Nok”")
        .max(60, "Keep it under 60 characters"),
      amount: z
        .string()
        .min(1, "Enter what it cost")
        .regex(/^\d+$/, "Enter numbers only")
        .transform(Number)
        .pipe(z.number().min(100, "Enter at least ₦100")),
      paidBy: z.string().min(1, "Choose who paid"),
      date: z.iso.date({ error: "Choose a date" }),
      method: z.enum(["even", "custom"]),
      memberIds: z.array(z.string()).min(1, "Choose who's splitting it"),
      custom: z.record(z.string(), z.string()),
    })
    .superRefine((values, ctx) => {
      const issue = (path: string, message: string) =>
        ctx.addIssue({ code: "custom", path: [path], message });

      if (
        values.paidBy !== WALLET_PAYER &&
        values.memberIds.length === 1 &&
        values.memberIds[0] === values.paidBy
      ) {
        issue("memberIds", "Add someone besides the person who paid");
      }
      if (values.paidBy === WALLET_PAYER) {
        if (!trip.wallet) issue("paidBy", "Set up the group wallet first");
        else if (values.amount > trip.walletBalance) {
          issue(
            "paidBy",
            `The wallet has ${formatNaira(trip.walletBalance)}. Choose who paid instead.`,
          );
        }
      }
      if (values.method === "custom") {
        const assigned = values.memberIds.reduce(
          (sum, id) => sum + (digits(values.custom[id] ?? "") || 0),
          0,
        );
        if (assigned !== values.amount) {
          issue(
            "custom",
            assigned < values.amount
              ? `${formatNaira(values.amount - assigned)} still to assign`
              : `That's ${formatNaira(assigned - values.amount)} more than the total`,
          );
        }
      }
    })
    .transform((values): SplitInput => ({
      ...values,
      custom: Object.fromEntries(
        values.memberIds.map((id) => [
          id,
          digits(values.custom[id] ?? "") || 0,
        ]),
      ),
    }));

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
