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
import { endOfDay, toDay, tripUrl } from "@/services/trips";
import type {
  ContributionMode,
  Currency,
  LedgerSettings,
  LeftoverChoice,
  MemberBalance,
  NextDue,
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
  balances: (Omit<MemberBalance, "nextDue"> & { nextDue: BackendNextDue })[];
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
  }[];
}

interface BackendSettlement {
  state: "NOT_READY" | "READY" | "SETTLED";
  checklist: {
    bookings: { count: number; spent: number };
    receipts: { attached: number; total: number };
  };
  whoOwesWhom: {
    from: string;
    to: string;
    amount: number;
    reason: "Split balance" | "Balance of share";
  }[];
  leftover: { amount: number; perMember: number; recipients: number };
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
}: BackendLedger["balances"][number]): MemberBalance => ({
  memberId,
  paidIn,
  share,
  splitOwed,
  owedToThem,
  balance,
  nextDue: toNextDue(nextDue),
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
  })),
  createdAt: split.createdAt,
  spentOn: split.spentOn ? toDay(split.spentOn) : undefined,
  receipt: split.receipt && { url: split.receipt.url },
});

const toSettlement = (report: BackendSettlement): Settlement => ({
  ready: report.state !== "NOT_READY",
  bookings: report.checklist.bookings,
  receipts: report.checklist.receipts,
  debts: report.whoOwesWhom.map(({ from, to, amount, reason }) => ({
    from,
    to,
    amount,
    reason: reason === "Split balance" ? "splits" : "share",
  })),
  leftover: {
    ...report.leftover,
    choice: report.leftoverAction && LEFTOVERS[report.leftoverAction],
  },
  totals: {
    spent: report.totals.groupSpent,
    perPerson: report.totals.averagePerPerson,
    abroad: report.totals.paidFromAbroad,
  },
});

const toWalletBody = (input: WalletInput) => ({
  contributionMode: input.mode === "custom" ? "CUSTOM" : "SAME",
  perPerson: input.perPerson,
  customShares: input.shares,
  installments: input.schedule.map((i) => ({
    name: i.label,
    amount: i.amount,
    dueDate: endOfDay(i.dueDate),
  })),
  // Everyone left out is marked as not required to pay.
  requiredMemberIds: input.required,
  autoCharge: input.autoCharge,
  // Left out, it stays as it is.
  autoChargePaused: input.autoChargePaused,
  autoReminders: input.autoReminders,
  coOrganizerSpendLimit: input.coOrganizerSpendLimit,
});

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
      balances: ledger.balances.map(toBalance),
      splits: splits.map(toSplit),
    };
  },

  /**
   * Sets up the wallet or replaces its plan. With custom shares the backend
   * leaves the standard share alone; tripsService.setBudget changes it.
   */
  saveWallet: async (tripId: string, input: WalletInput) =>
    toWallet(
      await api.put<BackendWallet>(
        tripUrl(tripId, "/wallet"),
        toWalletBody(input),
      ),
    ),

  updateLedger: async (tripId: string, patch: Partial<LedgerSettings>) => {
    await api.patch(tripUrl(tripId, "/ledger/settings"), {
      splitDefaultMethod:
        patch.defaultMethod && BACKEND_METHODS[patch.defaultMethod],
      payBackWithinHours: patch.payBackHours,
      nudgeEnabled: patch.allowNudges,
      instantSettle: patch.instantSettle,
    });
  },

  /** Every payment in and out of the wallet, as CSV text. */
  walletCsv: (tripId: string) => api.getText(tripUrl(tripId, "/ledger/export")),

  /** Returns the new split's id. */
  createSplit: async (tripId: string, input: SplitInput): Promise<string> => {
    const split = await api.post<{ id: string }>(
      tripUrl(tripId, "/splits"),
      toSplitBody(input),
    );
    return split.id;
  },

  /**
   * Says a part was paid back outside BRDRS. It moves no money and can't be
   * undone. Fails with a 409 if it was already paid back.
   */
  confirmShare: async (tripId: string, splitId: string, shareId: string) => {
    await api.post(
      tripUrl(
        tripId,
        `/splits/${encodeURIComponent(splitId)}/shares/${encodeURIComponent(shareId)}/confirm`,
      ),
    );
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
    await api.post(
      tripUrl(
        tripId,
        `/splits/${encodeURIComponent(splitId)}/shares/${encodeURIComponent(shareId)}/pay`,
      ),
      { pin },
    );
  },

  /**
   * Pays into the group wallet from your BRDRS Wallet in `input.currency`.
   * `amount` is in the trip's currency; `debited` is what came out of yours.
   */
  contribute: async (tripId: string, input: PayInInput) => {
    const result = await api.post<{ amount: number; debited: number }>(
      tripUrl(tripId, "/wallet/contribute"),
      input,
    );
    return { amount: result.amount, debited: result.debited };
  },

  /** Records a booking or cost paid for out of the group wallet. */
  spend: async (tripId: string, input: SpendInput) => {
    await api.post(tripUrl(tripId, "/wallet/spend"), {
      amount: input.amount,
      description: input.description,
      receiptKey: input.receiptKey,
    });
  },

  settlement: async (tripId: string) =>
    toSettlement(await api.get<BackendSettlement>(settlementUrl(tripId))),

  /** Refunds what's left to the people who paid in. It can't be undone. */
  close: async (tripId: string) =>
    toSettlement(
      await api.post<BackendSettlement>(`${settlementUrl(tripId)}/close`, {
        leftover: "REFUND_EVENLY",
      }),
    ),
};
