/**
 * A trip's group wallet, splits, ledger and settlement, from BRDRS-BACKEND's
 * /group-trips/:id routes. Amounts are in the trip's currency.
 */
import type {
  PayInInput,
  SpendInput,
  SplitInput,
  WalletInput,
} from "@/lib/schemas/money";
import { api } from "@/services/api/client";
import { toDay, tripUrl } from "@/services/trips";
import type {
  ContributionMode,
  Currency,
  LedgerSettings,
  LeftoverChoice,
  MemberBalance,
  NextDue,
  Refund,
  Settlement,
  Split,
  SplitMethod,
  TripMoneyPart,
} from "@/types/trip";

/* ---------- Backend shapes ---------- */

type BackendMode = "SAME" | "CUSTOM";
type BackendMethod = "EVEN" | "CUSTOM" | "BY_ROOM";
type BackendLeftover = "REFUND_EVENLY" | "KEEP_FOR_NEXT_TRIP";

interface BackendWallet {
  setUp: boolean;
  collected: number;
  spent: number;
  /** Doesn't count splits paid from the wallet, though `spent` does. */
  spentBookings: number;
  available: number;
  /**
   * Handed to an organizer, so it counts towards people's shares without
   * being in the wallet.
   */
  heldInCash?: number;
  plan: {
    contributionMode: BackendMode;
    installments: {
      id: string;
      name: string;
      amount: number;
      dueDate: string;
    }[];
    autoCharge: boolean;
    autoChargePaused: boolean;
    autoReminders: boolean;
  };
  spendingRules: { coOrganizerSpendLimit: number | null };
}

type BackendNextDue =
  | { status: "PAID_UP" }
  | { status: "DUE" | "OVERDUE"; amount: number; date?: string };

interface BackendLedgerSettings {
  splitDefaultMethod: BackendMethod;
  payBackWithinHours: number;
  nudgeEnabled: boolean;
  instantSettle: boolean;
}

interface BackendLedger {
  settings: BackendLedgerSettings;
  /** `nextDue` is null, like the amounts, for people whose payments aren't yours to see. */
  balances: (Omit<MemberBalance, "nextDue"> & {
    nextDue: BackendNextDue | null;
  })[];
}

interface BackendSplit {
  id: string;
  title: string;
  totalAmount: number;
  method: BackendMethod;
  /** Null when the member who paid has been removed. */
  paidBy: "WALLET" | { id: string } | null;
  createdAt: string;
  spentOn: string | null;
  /** A short-lived link for a private file; null url when it can't be made. */
  receipt: { url: string | null; isPrivate: boolean } | null;
  shares: {
    id: string;
    memberId: string;
    amount: number;
    settledAt: string | null;
    /** Marked as paid by hand, so it can be undone. */
    confirmedManually: boolean;
    lastNudgedAt: string | null;
  }[];
}

interface BackendSettlement {
  state: "NOT_READY" | "READY" | "SETTLED";
  checklist: {
    bookings: { count: number; spent: number };
    receipts: { attached: number; total: number };
  };
  /** Unpaid shares are owed to the group wallet: toMemberId null. */
  whoOwesWhom: {
    fromMemberId: string;
    from: string;
    toMemberId: string | null;
    to: string;
    amount: number;
    reason: "Split balance" | "Balance of share";
  }[];
  leftover: {
    amount: number;
    /** In proportion to what each paid in, never more. */
    refundPreview: { memberId: string; name: string; amount: number }[];
    recipients: number;
  };
  /** What was paid back once the trip closed or was cancelled. */
  refunds: { memberId: string | null; name: string | null; amount: number }[];
  totals: {
    groupSpent: number;
    averagePerPerson: number;
    paidFromAbroad: Currency[];
  };
  leftoverAction: BackendLeftover | null;
}

/* ---------- Mapping ---------- */

const MODES: Record<BackendMode, ContributionMode> = {
  SAME: "same",
  CUSTOM: "custom",
};

const METHODS: Record<BackendMethod, SplitMethod> = {
  EVEN: "even",
  CUSTOM: "custom",
  BY_ROOM: "by-room",
};

const BACKEND_METHODS: Record<SplitMethod, BackendMethod> = {
  even: "EVEN",
  custom: "CUSTOM",
  "by-room": "BY_ROOM",
};

const LEFTOVERS: Record<BackendLeftover, LeftoverChoice> = {
  REFUND_EVENLY: "refund",
  KEEP_FOR_NEXT_TRIP: "keep",
};

/** Differences between amounts pick up floating-point noise. */
const roundCents = (amount: number) => Math.round(amount * 100) / 100;

type WalletPart = Omit<TripMoneyPart, "splits" | "ledger" | "balances">;

const toWallet = (wallet: BackendWallet): WalletPart => ({
  paymentSchedule: wallet.plan.installments.map((i) => ({
    id: i.id,
    label: i.name,
    amount: i.amount,
    dueDate: toDay(i.dueDate),
  })),
  wallet: wallet.setUp
    ? {
        mode: MODES[wallet.plan.contributionMode],
        coOrganizerSpendLimit: wallet.spendingRules.coOrganizerSpendLimit,
        autoCharge: wallet.plan.autoCharge,
        autoChargePaused: wallet.plan.autoChargePaused,
        autoReminders: wallet.plan.autoReminders,
      }
    : null,
  walletBalance: wallet.available,
  walletCash: wallet.heldInCash ?? 0,
  walletSpent: wallet.spent,
  walletBookings: wallet.spentBookings,
  walletRefunded: roundCents(
    wallet.collected - wallet.spent - wallet.available,
  ),
});

const toNextDue = (due: BackendNextDue): NextDue =>
  due.status === "PAID_UP"
    ? { status: "paid-up" }
    : {
        status: due.status === "OVERDUE" ? "overdue" : "due",
        amount: due.amount,
        date: due.date && toDay(due.date),
      };

const toLedgerSettings = (settings: BackendLedgerSettings): LedgerSettings => ({
  defaultMethod: METHODS[settings.splitDefaultMethod],
  payBackHours: settings.payBackWithinHours,
  allowNudges: settings.nudgeEnabled,
  instantSettle: settings.instantSettle,
});

const toBalance = ({
  memberId,
  paidIn,
  share,
  splitOwed,
  owedToThem,
  balance,
  nextDue,
  lastNudgedAt,
}: Omit<MemberBalance, "nextDue"> & {
  nextDue: BackendNextDue;
}): MemberBalance => ({
  memberId,
  paidIn,
  share,
  splitOwed,
  owedToThem,
  balance,
  nextDue: toNextDue(nextDue),
  lastNudgedAt: lastNudgedAt ?? null,
});

const toSplit = (split: BackendSplit): Split => ({
  id: split.id,
  title: split.title,
  amount: split.totalAmount,
  paidBy: split.paidBy === "WALLET" ? undefined : split.paidBy?.id,
  fromWallet: split.paidBy === "WALLET",
  method: METHODS[split.method],
  shares: split.shares.map((share) => ({
    id: share.id,
    memberId: share.memberId,
    amount: share.amount,
    settled: !!share.settledAt,
    confirmedManually: share.confirmedManually,
    lastNudgedAt: share.lastNudgedAt,
  })),
  createdAt: split.createdAt,
  spentOn: split.spentOn ? toDay(split.spentOn) : undefined,
  receipt: split.receipt && { url: split.receipt.url },
});

const toRefund = (refund: BackendSettlement["refunds"][number]): Refund => ({
  memberId: refund.memberId,
  name: refund.name,
  amount: refund.amount,
});

const toSettlement = (report: BackendSettlement): Settlement => ({
  ready: report.state !== "NOT_READY",
  bookings: report.checklist.bookings,
  receipts: report.checklist.receipts,
  debts: report.whoOwesWhom.map((debt) => ({
    fromId: debt.fromMemberId,
    from: debt.from,
    toId: debt.toMemberId,
    to: debt.to,
    amount: debt.amount,
    reason:
      debt.reason === "Split balance"
        ? ("splits" as const)
        : ("share" as const),
  })),
  leftover: {
    amount: report.leftover.amount,
    refundPreview: report.leftover.refundPreview.map(toRefund),
    recipients: report.leftover.recipients,
    choice: report.leftoverAction && LEFTOVERS[report.leftoverAction],
  },
  refunds: report.refunds.map(toRefund),
  totals: {
    spent: report.totals.groupSpent,
    perPerson: report.totals.averagePerPerson,
    abroad: report.totals.paidFromAbroad,
  },
});

/**
 * The whole wallet. In custom mode perPerson is the standard share, which
 * people left out of customShares owe (or nothing, if they declined).
 */
const toWalletBody = (input: WalletInput) => ({
  contributionMode: input.mode === "custom" ? "CUSTOM" : "SAME",
  perPerson: input.perPerson,
  customShares: input.shares,
  installments: input.schedule.map((i) => ({
    name: i.label,
    amount: i.amount,
    // A plain day lasts until its end in Nigeria.
    dueDate: i.dueDate,
  })),
  // Everyone left out is marked as not required to pay.
  requiredMemberIds: input.required,
  autoCharge: input.autoCharge,
  autoReminders: input.autoReminders,
  // Left out, it stays as it is.
  coOrganizerSpendLimit: input.coOrganizerSpendLimit,
});

/** Wallet settings that can be saved on their own, leaving the rest. */
export type WalletPatch = Partial<{
  coOrganizerSpendLimit: number | null;
  autoCharge: boolean;
  autoChargePaused: boolean;
  autoReminders: boolean;
}>;

const toSplitBody = (input: SplitInput) => ({
  title: input.title,
  totalAmount: input.amount,
  method: BACKEND_METHODS[input.method],
  paidFromWallet: input.paidBy === null,
  paidByMemberId: input.paidBy ?? undefined,
  receiptKey: input.receiptKey,
  // A plain day: the backend refuses one in the future.
  spentOn: input.spentOn,
  // Splits go in the trip chat, so people see what they owe.
  shareInChat: true,
  ...(input.method === "custom"
    ? { customAmounts: input.shares }
    : { participantIds: input.shares.map((s) => s.memberId) }),
});

/* ---------- Requests ---------- */

const settlementUrl = (tripId: string) => tripUrl(tripId, "/settlement");

const splitUrl = (tripId: string, splitId: string, path = "") =>
  tripUrl(tripId, `/splits/${encodeURIComponent(splitId)}${path}`);

const shareUrl = (
  tripId: string,
  splitId: string,
  shareId: string,
  action: string,
) =>
  splitUrl(tripId, splitId, `/shares/${encodeURIComponent(shareId)}/${action}`);

/** One key for the same payment until it's through, so trying again after a lost answer doesn't pay twice. */
const presses = new Map<string, string>();
function pressOf(what: unknown[]) {
  const id = JSON.stringify(what);
  const key = presses.get(id) ?? crypto.randomUUID();
  presses.set(id, key);
  return { key, done: () => presses.delete(id) };
}

export const moneyService = {
  get: async (tripId: string): Promise<TripMoneyPart> => {
    const [wallet, ledger, splits] = await Promise.all([
      api.get<BackendWallet>(tripUrl(tripId, "/wallet")),
      api.get<BackendLedger>(tripUrl(tripId, "/ledger")),
      api.get<BackendSplit[]>(tripUrl(tripId, "/splits")),
    ]);
    return {
      ...toWallet(wallet),
      ledger: toLedgerSettings(ledger.settings),
      balances: ledger.balances.flatMap((b) =>
        b.nextDue ? [toBalance({ ...b, nextDue: b.nextDue })] : [],
      ),
      splits: splits.map(toSplit),
    };
  },

  /**
   * Sets up the wallet or replaces its plan, the standard share included.
   * The schedule has to add up to it.
   */
  saveWallet: async (tripId: string, input: WalletInput) =>
    toWallet(
      await api.put<BackendWallet>(
        tripUrl(tripId, "/wallet"),
        toWalletBody(input),
      ),
    ),

  /** Changes only these settings: the shares and schedule stay as they are. */
  updateWallet: async (tripId: string, patch: WalletPatch) =>
    toWallet(await api.put<BackendWallet>(tripUrl(tripId, "/wallet"), patch)),

  /** Changes only when people pay and how much each time. It has to add up to the share. */
  saveSchedule: async (tripId: string, schedule: WalletInput["schedule"]) =>
    toWallet(
      await api.put<BackendWallet>(tripUrl(tripId, "/wallet"), {
        installments: schedule.map((i) => ({
          name: i.label,
          amount: i.amount,
          dueDate: i.dueDate,
        })),
      }),
    ),

  /**
   * The organizer pays in the cash people gave them, from their own BRDRS
   * Wallet.
   */
  addCash: async (tripId: string, pin: string) => {
    await api.post(tripUrl(tripId, "/wallet/cash"), { pin });
  },

  updateLedger: async (tripId: string, patch: Partial<LedgerSettings>) => {
    await api.patch(tripUrl(tripId, "/ledger/settings"), {
      splitDefaultMethod:
        patch.defaultMethod && BACKEND_METHODS[patch.defaultMethod],
      payBackWithinHours: patch.payBackHours,
      nudgeEnabled: patch.allowNudges,
      instantSettle: patch.instantSettle,
    });
  },

  /**
   * Every payment in and out of the wallet, each person's part of each split
   * and everyone's balance, as CSV text.
   */
  walletCsv: (tripId: string) => api.getText(tripUrl(tripId, "/ledger/export")),

  /**
   * Pushes a reminder of what they owe, their share and splits, and resolves
   * to when it was sent. Needs nudges turned on.
   */
  nudge: async (tripId: string, memberId: string) =>
    (
      await api.post<{ lastNudgedAt: string }>(
        tripUrl(tripId, "/ledger/nudge"),
        { memberId },
      )
    ).lastNudgedAt,

  /**
   * Returns the new split's id. A co-organizer paying from the wallet gets a
   * 403 over their spending limit or the approval threshold.
   */
  createSplit: async (tripId: string, input: SplitInput): Promise<string> => {
    const split = await api.post<{ id: string }>(
      tripUrl(tripId, "/splits"),
      toSplitBody(input),
    );
    return split.id;
  },

  /**
   * Fixes its title, day or receipt; null takes the receipt off and deletes
   * its file. Amounts and people can't change.
   */
  updateSplit: async (
    tripId: string,
    splitId: string,
    patch: { title?: string; spentOn?: string; receiptKey?: string | null },
  ) => {
    await api.patch(splitUrl(tripId, splitId), patch);
  },

  /**
   * Fails with a 409 once money has moved: the wallet paid it, or someone
   * paid their part back. Marks made by hand can be undone first.
   */
  deleteSplit: async (tripId: string, splitId: string) => {
    await api.delete(splitUrl(tripId, splitId));
  },

  /**
   * Says a part was paid back outside BRDRS. It moves no money. Fails with a
   * 409 if it was already paid back, and a 403 for your own part.
   */
  confirmShare: async (tripId: string, splitId: string, shareId: string) => {
    await api.post(shareUrl(tripId, splitId, shareId, "confirm"));
  },

  /**
   * Undoes "mark as paid" on a part confirmed by hand. A 409 for one paid in
   * the app.
   */
  unconfirmShare: async (tripId: string, splitId: string, shareId: string) => {
    await api.post(shareUrl(tripId, splitId, shareId, "unconfirm"));
  },

  /**
   * Pays your part of a split back to whoever paid, from your BRDRS Wallet
   * in the trip's currency. Only works while instant settle is on. Fails
   * with a 409 if it was already paid back.
   */
  payShare: async (
    tripId: string,
    splitId: string,
    shareId: string,
    pin: string,
  ) => {
    await api.post(shareUrl(tripId, splitId, shareId, "pay"), { pin });
  },

  /**
   * Pays into the group wallet from your BRDRS Wallet in `input.currency`.
   * `amount` is in the trip's currency, and a 400 when it's more than you
   * still owe; `debited` is what came out of yours.
   */
  contribute: async (tripId: string, { pin, ...input }: PayInInput) => {
    const press = pressOf([tripId, input]);
    const result = await api.post<{ amount: number; debited: number }>(
      tripUrl(tripId, "/wallet/contribute"),
      { ...input, pin, idempotencyKey: press.key },
    );
    press.done();
    return { amount: result.amount, debited: result.debited };
  },

  /** Records a booking or cost paid for out of the group wallet. */
  spend: async (tripId: string, input: SpendInput) => {
    const press = pressOf([tripId, input.amount, input.description]);
    await api.post(tripUrl(tripId, "/wallet/spend"), {
      amount: input.amount,
      description: input.description,
      receiptKey: input.receiptKey,
      idempotencyKey: press.key,
    });
    press.done();
  },

  settlement: async (tripId: string) =>
    toSettlement(await api.get<BackendSettlement>(settlementUrl(tripId))),

  /**
   * Refunds what's left to the people who paid in, in proportion to what
   * each paid. It can't be undone.
   */
  close: async (tripId: string) =>
    toSettlement(
      await api.post<BackendSettlement>(`${settlementUrl(tripId)}/close`, {
        leftover: "REFUND_EVENLY",
      }),
    ),
};
