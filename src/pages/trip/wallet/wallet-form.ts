import {
  formatMoney,
  parseAmount,
  parseISODate,
  startOfToday,
  toISODate,
} from "@/lib/format";
import {
  walletSchema,
  type InstallmentDraft,
  type WalletFormValues,
  type WalletInput,
} from "@/lib/schemas/money";
import { memberOverdue, memberOwes } from "@/lib/trip-stats";
import type { Member, Trip } from "@/types/trip";

export const MODES = [
  { value: "same", label: "Same for everyone" },
  { value: "custom", label: "Custom per person" },
] as const;

export type SetupStart = "blank" | "budget";

const newRowId = () => `inst_${Math.random().toString(36).slice(2, 10)}`;

const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

/** Half as a deposit in two weeks, the rest two weeks before the trip. */
export function suggestedSchedule(
  trip: Trip,
  perPerson: number,
): InstallmentDraft[] {
  const start = trip.startDate ? parseISODate(trip.startDate) : null;
  const today = startOfToday();
  let deposit = addDays(today, 14);
  if (start && deposit > start) deposit = start;
  const final = start ? addDays(start, -14) : addDays(today, 44);

  if (final <= deposit) {
    return [
      {
        id: newRowId(),
        label: "Full payment",
        amount: String(perPerson),
        dueDate: toISODate(deposit),
      },
    ];
  }
  const half = Math.round(perPerson / 2);
  return [
    {
      id: newRowId(),
      label: "Deposit",
      amount: String(half),
      dueDate: toISODate(deposit),
    },
    {
      id: newRowId(),
      label: "Final payment",
      amount: String(Math.round((perPerson - half) * 100) / 100),
      dueDate: toISODate(final),
    },
  ];
}

export const blankRow = (): InstallmentDraft => ({
  id: newRowId(),
  label: "",
  amount: "",
  dueDate: "",
});

export function initialValues(
  trip: Trip,
  start?: SetupStart,
): WalletFormValues {
  const going = trip.members.filter((m) => m.rsvp === "going");
  const required = going.filter((m) => !m.exempt).map((m) => m.id);
  const shares = (fallback: number) =>
    Object.fromEntries(
      going.map((m) => [m.id, String(m.share ?? (fallback || ""))]),
    );

  if (trip.wallet) {
    return {
      mode: trip.wallet.mode,
      perPerson: trip.budgetPerPerson ? String(trip.budgetPerPerson) : "",
      shares: shares(trip.budgetPerPerson),
      required,
      schedule: trip.paymentSchedule.map((i) => ({
        id: i.id,
        label: i.label,
        amount: String(i.amount),
        dueDate: i.dueDate,
      })),
      spendLimit: spendLimitText(trip),
      autoCharge: trip.wallet.autoCharge,
      autoReminders: trip.wallet.autoReminders,
    };
  }

  const perPerson = start === "budget" ? trip.budgetPerPerson : 0;
  return {
    mode: "same",
    perPerson: perPerson ? String(perPerson) : "",
    shares: shares(perPerson),
    required,
    schedule: perPerson ? suggestedSchedule(trip, perPerson) : [blankRow()],
    spendLimit: spendLimitText(trip),
    // Both start on, as they do on the backend.
    autoCharge: true,
    autoReminders: true,
  };
}

/**
 * The wallet as it's saved, to send again with one thing changed: the
 * backend replaces the whole wallet each time. Null, with the reason, when
 * what's saved no longer passes the form's checks.
 */
export function savedWallet(
  trip: Trip,
): { input: WalletInput } | { problem: string } {
  const parsed = walletSchema(trip).safeParse(initialValues(trip));
  if (parsed.success) return { input: parsed.data };
  return {
    problem:
      parsed.error.issues[0]?.message ?? "Check the wallet's settings first.",
  };
}

const spendLimitText = (trip: Trip) => {
  const limit = trip.wallet?.coOrganizerSpendLimit;
  return limit === null || limit === undefined ? "" : String(Math.round(limit));
};

/** Whether the form would save the same thing. Row ids aren't part of it. */
export function sameValues(a: WalletFormValues, b: WalletFormValues) {
  const comparable = (values: WalletFormValues) =>
    JSON.stringify({
      ...values,
      required: [...values.required].sort(),
      shares: Object.entries(values.shares).sort(),
      schedule: values.schedule.map((row) => [
        row.label,
        row.amount,
        row.dueDate,
      ]),
    });
  return comparable(a) === comparable(b);
}

export const amountOf = (value: string) => parseAmount(value) || 0;

export function paySubtitle(trip: Trip, member: Member, required: boolean) {
  const role =
    member.role === "organizer"
      ? "Organizer"
      : member.role === "co-organizer"
        ? "Co-organizer"
        : null;
  if (member.rsvp !== "going") {
    if (member.rsvp === "pending" && !member.lastActiveAt) {
      return { text: "Hasn't joined" };
    }
    if (member.rsvp === "declined") return { text: "Not going" };
    return { text: `RSVP: ${member.rsvp}` };
  }
  if (!required) {
    return { text: [role, "not required to pay"].filter(Boolean).join(" · ") };
  }
  const left = memberOwes(trip, member);
  const status = left
    ? `${formatMoney(left, trip.currency)} left`
    : "paid in full";
  return {
    text: [role, status].filter(Boolean).join(" · "),
    overdue: memberOverdue(trip, member) > 0,
  };
}
