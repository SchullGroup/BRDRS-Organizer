import { useEffect, useState } from "react";
import { Plus, Wallet, X } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { ToggleRow } from "@/components/form/ToggleRow";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { StatGroup, type Stat } from "@/components/ui/StatGroup";
import { Switch } from "@/components/ui/Switch";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  daysUntil,
  formatMoney,
  groupAmount,
  parseAmount,
  parseISODate,
  plural,
  sameAmount,
  startOfToday,
  toISODate,
} from "@/lib/format";
import {
  customShare,
  installmentProblems,
  NO_PIN_MESSAGE,
  walletSchema,
  type InstallmentDraft,
  type WalletFormValues,
} from "@/lib/schemas/money";
import {
  canChangeMoney,
  memberOverdue,
  memberOwes,
  memberShare,
  tripStats,
} from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import type { AuthUser } from "@/services/session";
import { useAuth } from "@/stores/auth-context";
import { useTrips } from "@/stores/trips-context";
import type { Member, Trip } from "@/types/trip";
import { PayInDialog } from "./PayInDialog";
import { SpendDialog } from "./SpendDialog";
import { useTripOutlet } from "./trip-outlet";

const MODES = [
  { value: "same", label: "Same for everyone" },
  { value: "custom", label: "Custom per person" },
] as const;

type SetupStart = "blank" | "budget";

const newRowId = () => `inst_${Math.random().toString(36).slice(2, 10)}`;

const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

/** Half as a deposit in two weeks, the rest two weeks before the trip. */
function suggestedSchedule(trip: Trip, perPerson: number): InstallmentDraft[] {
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

const blankRow = (): InstallmentDraft => ({
  id: newRowId(),
  label: "",
  amount: "",
  dueDate: "",
});

function initialValues(trip: Trip, start?: SetupStart): WalletFormValues {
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
    };
  }

  const perPerson = start === "budget" ? trip.budgetPerPerson : 0;
  return {
    mode: "same",
    perPerson: perPerson ? String(perPerson) : "",
    shares: shares(perPerson),
    required,
    schedule: perPerson ? suggestedSchedule(trip, perPerson) : [blankRow()],
  };
}

/** Whether the form would save the same thing. Row ids aren't part of it. */
function sameValues(a: WalletFormValues, b: WalletFormValues) {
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

const amountOf = (value: string) => parseAmount(value) || 0;

/** Why the wallet's plan can't be changed, or null when it can. */
function lockedReason(trip: Trip) {
  if (!["draft", "collecting"].includes(trip.status)) {
    return `This trip is ${trip.status}, so its wallet can't be changed.`;
  }
  if (!canChangeMoney(trip)) {
    return "Only the organizer can change the group wallet.";
  }
  return null;
}

/** Stats from the saved trip, not the draft. */
function walletStats(trip: Trip): Stat[] {
  const stats = tripStats(trip);
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const splits = trip.splits.filter((s) => s.fromWallet).length;
  const spentOn = [
    trip.walletBookings ? plural(trip.walletBookings, "booking") : null,
    splits ? plural(splits, "split") : null,
  ].filter(Boolean);
  return [
    {
      label: "Collected",
      value: money(stats.collected),
      hint: trip.wallet ? `${stats.collectedPercent}% of target` : "—",
    },
    {
      label: "Target",
      value: trip.wallet ? money(stats.target) : "Not set",
      hint: trip.wallet
        ? plural(
            trip.members.filter((m) => !m.exempt).length,
            "person",
            "people",
          )
        : "—",
    },
    {
      label: "Spent",
      value: money(trip.walletSpent),
      hint: spentOn.join(", ") || "Nothing yet",
    },
    {
      label: "Available",
      value: money(trip.walletBalance),
      hint: trip.walletFrozen
        ? "Frozen"
        : trip.walletBalance > 0
          ? "Ready to spend"
          : "Nothing to spend",
      hintTone: trip.walletFrozen
        ? "danger"
        : trip.walletBalance > 0
          ? "positive"
          : "muted",
    },
  ];
}

const FrozenNotice = ({ trip }: { trip: Trip }) =>
  trip.walletFrozen ? (
    <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
      This wallet is frozen while BRDRS support reviews it. No money can go in
      or out until they're done.
    </p>
  ) : null;

export const WalletPage = () => {
  const trip = useTripOutlet();
  const [start, setStart] = useState<SetupStart | null>(null);
  const [saved, setSaved] = useState<{ text: string; count: number }>({
    text: "",
    count: 0,
  });

  useEffect(() => {
    if (!saved.text) return;
    const timer = setTimeout(
      () => setSaved((current) => ({ ...current, text: "" })),
      3000,
    );
    return () => clearTimeout(timer);
  }, [saved]);

  if (!trip.wallet && !start) {
    return <WalletEmpty trip={trip} onStart={setStart} />;
  }
  return (
    <WalletForm
      // A new form after each save, filled in from what was saved.
      key={`${trip.id}-${saved.count}`}
      trip={trip}
      start={start ?? undefined}
      notice={saved.text}
      onSaved={(text) => {
        setStart(null);
        setSaved(({ count }) => ({ text, count: count + 1 }));
      }}
      onCancel={() => setStart(null)}
    />
  );
};

const WalletForm = ({
  trip,
  start,
  notice,
  onSaved,
  onCancel,
}: {
  trip: Trip;
  start?: SetupStart;
  /** Says the last save worked. */
  notice: string;
  onSaved: (notice: string) => void;
  onCancel: () => void;
}) => {
  const { saveWallet } = useTrips();
  const { pending, error, run } = useAction();
  const latest = initialValues(trip, start);
  const [base, setBase] = useState(latest);
  const { values, errors, setValue, setValues, validate } =
    useZodForm<WalletFormValues>(latest);

  // Follow changes made elsewhere, unless there are edits here to lose.
  if (!sameValues(base, latest)) {
    if (sameValues(values, base)) setValues(latest);
    setBase(latest);
  }

  const settingUp = !trip.wallet;
  const locked = lockedReason(trip);
  const dirty = settingUp || !sameValues(values, latest);

  const submit = async () => {
    const data = validate(walletSchema(trip));
    if (!data) return;
    const done = await run(
      () => saveWallet(trip, data),
      settingUp
        ? "We couldn't set up the wallet. Try again."
        : "We couldn't save every change. Check them and try again.",
    );
    if (done) onSaved(settingUp ? "Wallet set up" : "Changes saved");
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Group wallet"
        description="Contribution amounts, deadlines and who pays in"
        actions={
          <>
            <span
              role="status"
              className={notice ? "text-sm text-green-700" : "sr-only"}
            >
              {notice}
            </span>
            {settingUp && (
              <Button variant="outline" disabled={pending} onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button
              type="submit"
              form="wallet-form"
              disabled={!dirty || !!locked}
              isLoading={pending}
            >
              {settingUp ? "Save wallet" : "Save changes"}
            </Button>
          </>
        }
      />

      <FrozenNotice trip={trip} />
      {locked && (
        <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600">
          {locked}
        </p>
      )}
      <FormAlert message={error} />

      <StatGroup stats={walletStats(trip)} />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <form
          id="wallet-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <fieldset disabled={!!locked || pending} className="min-w-0">
            <ContributionsCard
              trip={trip}
              values={values}
              errors={errors}
              setValue={setValue}
            />
          </fieldset>
        </form>

        <div className="flex flex-col gap-5">
          {trip.wallet && <YourShareCard trip={trip} />}
          <WhoPaysCard
            trip={trip}
            required={values.required}
            error={errors.required}
            disabled={!!locked || pending}
            onChange={(ids) => setValue("required", ids)}
          />
          {trip.wallet && <SpendingRules trip={trip} />}
        </div>
      </div>
    </div>
  );
};

type SetValue = <K extends keyof WalletFormValues>(
  key: K,
  value: WalletFormValues[K],
) => void;

const ContributionsCard = ({
  trip,
  values,
  errors,
  setValue,
}: {
  trip: Trip;
  values: WalletFormValues;
  errors: Partial<Record<keyof WalletFormValues, string>>;
  setValue: SetValue;
}) => {
  const custom = values.mode === "custom";
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const symbol = CURRENCY_SYMBOLS[trip.currency];
  const perPerson = amountOf(values.perPerson);
  const requiredPeople = trip.members.filter((m) =>
    values.required.includes(m.id),
  );
  // The target counts everyone who'd have to pay if they came.
  const undecided = trip.members.filter((m) => m.rsvp !== "going" && !m.exempt);
  const target = [...requiredPeople, ...undecided].reduce(
    (sum, m) => sum + (custom ? customShare(m, values) || 0 : perPerson),
    0,
  );
  const scheduleTotal = values.schedule.reduce(
    (sum, row) => sum + amountOf(row.amount),
    0,
  );
  const adds = sameAmount(scheduleTotal, perPerson) && perPerson > 0;
  // With custom shares it's saved as a trip setting, which is the organizer's.
  const fixedShare = custom && trip.myRole !== "organizer";

  const setRow = (id: string, patch: Partial<InstallmentDraft>) =>
    setValue(
      "schedule",
      values.schedule.map((row) =>
        row.id === id ? { ...row, ...patch } : row,
      ),
    );

  return (
    <SectionCard title="Contributions">
      <div className="flex flex-col gap-5">
        <Field group label="How much each person pays">
          {() => (
            <SegmentedTabs
              label="How much each person pays"
              options={MODES}
              value={values.mode}
              onChange={(mode) => setValue("mode", mode)}
              className="w-full [&>button]:flex-1"
            />
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={custom ? "Standard share" : "Per person"}
            hint={
              custom
                ? fixedShare
                  ? "Only the organizer can change this"
                  : "The schedule is written for this amount and scales to each share"
                : undefined
            }
            error={errors.perPerson}
          >
            {(control) => (
              <AffixInput
                {...control}
                data-field="perPerson"
                prefix={symbol}
                inputMode="decimal"
                placeholder="200,000"
                readOnly={fixedShare}
                value={groupAmount(values.perPerson)}
                onChange={(v) => setValue("perPerson", cleanAmount(v))}
              />
            )}
          </Field>
          <Field
            label="Wallet target"
            hint={
              undecided.length
                ? `Includes ${plural(undecided.length, "person", "people")} who ${undecided.length === 1 ? "hasn't" : "haven't"} said they're going`
                : undefined
            }
          >
            {(control) => (
              <input
                {...control}
                readOnly
                value={`${money(target)} · ${plural(requiredPeople.length + undecided.length, "person", "people")}`}
                className={cn(inputClass, "bg-slate-50 text-slate-700")}
              />
            )}
          </Field>
        </div>

        {custom && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm text-slate-700">
              Each person's share
            </legend>
            {requiredPeople.length ? (
              requiredPeople.map((member, index) => (
                <div key={member.id} className="flex items-center gap-3">
                  <Avatar name={member.name} single />
                  <label
                    htmlFor={`share-${member.id}`}
                    className="min-w-0 flex-1 truncate text-[15px] text-slate-900"
                  >
                    {member.isYou ? `${member.name} (you)` : member.name}
                  </label>
                  <div className="w-40 shrink-0">
                    <AffixInput
                      id={`share-${member.id}`}
                      data-field={index === 0 ? "shares" : undefined}
                      prefix={symbol}
                      inputMode="decimal"
                      placeholder="200,000"
                      value={groupAmount(values.shares[member.id] ?? "")}
                      onChange={(v) =>
                        setValue("shares", {
                          ...values.shares,
                          [member.id]: cleanAmount(v),
                        })
                      }
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">
                Turn on people who must pay in to give them a share.
              </p>
            )}
            {errors.shares && (
              <p role="alert" className="text-xs text-red-600">
                {errors.shares}
              </p>
            )}
          </fieldset>
        )}

        <fieldset
          aria-labelledby="schedule-label"
          className="flex min-w-0 flex-col gap-2"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p id="schedule-label" className="text-sm text-slate-700">
              Payment schedule
            </p>
            <p
              className={cn(
                "text-sm tabular-nums",
                adds ? "text-green-700" : "text-amber-700",
              )}
            >
              {adds || !perPerson
                ? `Adds up to ${money(scheduleTotal)}`
                : `Adds up to ${money(scheduleTotal)} of ${money(perPerson)}`}
            </p>
          </div>

          <div
            aria-hidden
            className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_2rem] gap-2 text-xs text-slate-500 sm:grid"
          >
            <span>Name</span>
            <span>Amount</span>
            <span>Due date</span>
          </div>

          <ul className="flex flex-col gap-3 sm:gap-2">
            {values.schedule.map((row, index) => {
              const problems = errors.schedule
                ? installmentProblems(row, trip)
                : null;
              const n = index + 1;
              return (
                <li
                  key={row.id}
                  className="grid grid-cols-[minmax(0,1fr)_2rem] gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_2rem]"
                >
                  <input
                    aria-label={`Installment ${n} name`}
                    data-field={index === 0 ? "schedule" : undefined}
                    aria-invalid={problems?.label || undefined}
                    placeholder="Deposit"
                    value={row.label}
                    maxLength={40}
                    onChange={(e) => setRow(row.id, { label: e.target.value })}
                    className={cn(inputClass, "col-start-1")}
                  />
                  <div className="col-start-1 sm:col-start-auto">
                    <AffixInput
                      aria-label={`Installment ${n} amount`}
                      aria-invalid={problems?.amount || undefined}
                      prefix={symbol}
                      inputMode="decimal"
                      placeholder="100,000"
                      value={groupAmount(row.amount)}
                      onChange={(v) =>
                        setRow(row.id, { amount: cleanAmount(v) })
                      }
                    />
                  </div>
                  <input
                    type="date"
                    aria-label={`Installment ${n} due date`}
                    aria-invalid={problems?.dueDate || undefined}
                    value={row.dueDate}
                    min={toISODate(startOfToday())}
                    max={trip.startDate ?? undefined}
                    onChange={(e) =>
                      setRow(row.id, { dueDate: e.target.value })
                    }
                    className={cn(inputClass, "col-start-1 sm:col-start-auto")}
                  />
                  <button
                    type="button"
                    disabled={values.schedule.length === 1}
                    onClick={() =>
                      setValue(
                        "schedule",
                        values.schedule.filter((r) => r.id !== row.id),
                      )
                    }
                    className="col-start-2 row-start-1 flex size-8 cursor-pointer items-center justify-center self-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-40 sm:col-start-4"
                  >
                    <X className="size-4" />
                    <span className="sr-only">Remove installment {n}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {errors.schedule && (
            <p role="alert" className="text-xs text-red-600">
              {errors.schedule}
            </p>
          )}
          <div>
            <button
              type="button"
              disabled={values.schedule.length >= 6}
              onClick={() =>
                setValue("schedule", [...values.schedule, blankRow()])
              }
              className="inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="size-4" />
              Add installment
            </button>
          </div>
        </fieldset>

        {/* The backend saves these settings but doesn't act on them yet. */}
        <div className="flex flex-col gap-4 border-t border-slate-200 pt-5">
          <ToggleRow
            label="Auto-charge on due dates"
            description="Coming soon: charges each member's BRDRS Wallet, then Card"
            checked={false}
            disabled
          />
          <ToggleRow
            label="Automatic reminders"
            description="Coming soon: 3 days before, on the due date, then until paid"
            checked={false}
            disabled
          />
        </div>
      </div>
    </SectionCard>
  );
};

function paySubtitle(trip: Trip, member: Member, required: boolean) {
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

const WhoPaysCard = ({
  trip,
  required,
  error,
  disabled,
  onChange,
}: {
  trip: Trip;
  required: string[];
  error?: string;
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) => (
  <SectionCard
    title="Who must pay in"
    action={
      <span className="text-sm text-slate-500">{required.length} required</span>
    }
  >
    {trip.members.length ? (
      <ul className="flex flex-col gap-3">
        {trip.members.map((member, index) => {
          const going = member.rsvp === "going";
          const on = going && required.includes(member.id);
          const subtitle = paySubtitle(trip, member, on);
          const name = member.isYou ? `${member.name} (you)` : member.name;
          const fixed = !going
            ? "Only people going can be asked to pay"
            : member.role === "organizer"
              ? "The organizer always pays in"
              : undefined;
          return (
            <li key={member.id} className="flex items-center gap-3">
              <Avatar
                name={member.name}
                single
                className={member.isYou ? "bg-blue-500" : undefined}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] text-slate-900">{name}</p>
                <p className="truncate text-xs text-slate-500">
                  {subtitle.text}
                  {subtitle.overdue && (
                    <span className="text-red-600"> · overdue</span>
                  )}
                </p>
              </div>
              <Switch
                data-field={index === 0 ? "required" : undefined}
                checked={on}
                disabled={disabled || !!fixed}
                title={fixed}
                aria-label={`${member.name} must pay in`}
                onCheckedChange={(next) =>
                  onChange(
                    next
                      ? [...required, member.id]
                      : required.filter((id) => id !== member.id),
                  )
                }
              />
            </li>
          );
        })}
      </ul>
    ) : (
      <p className="py-3 text-center text-sm text-slate-500">
        Invite people to choose who pays in.
      </p>
    )}
    {error && (
      <p role="alert" className="mt-3 text-xs text-red-600">
        {error}
      </p>
    )}
    <p className="mt-4 text-xs text-slate-500">
      People who aren't required can still chip in. Their share isn't chased.
    </p>
  </SectionCard>
);

/** Says what was just done, until something else is. */
const Notice = ({ text }: { text: string }) => (
  <p role="status" className={text ? "mt-3 text-sm text-green-700" : "sr-only"}>
    {text}
  </p>
);

/** Why you can't pay in right now, or null when you can. */
function payInBlocked(trip: Trip, you: Member, user: AuthUser | null) {
  if (you.rsvp === "declined") return "You've said you're not going.";
  if (!memberOwes(trip, you)) {
    return you.rsvp === "going" && !you.exempt
      ? null
      : "You don't have a share to pay.";
  }
  if (trip.walletFrozen)
    return "The wallet is frozen, so it can't take payments.";
  if (trip.status === "draft") {
    return "Payments open once the trip is published.";
  }
  if (trip.status !== "collecting") {
    return `This trip is ${trip.status}, so it isn't taking payments.`;
  }
  if (user?.hasTransactionPin === false) return NO_PIN_MESSAGE;
  return null;
}

/** What you owe the wallet yourself, and where you pay it. */
const YourShareCard = ({ trip }: { trip: Trip }) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const you = trip.members.find((m) => m.isYou);
  if (!you) return null;

  const money = (amount: number) => formatMoney(amount, trip.currency);
  const owes = memberOwes(trip, you);
  const overdue = memberOverdue(trip, you);
  const blocked = payInBlocked(trip, you, user);
  const paidUp = !owes && !blocked;
  const rows = [
    { label: "Your share", value: money(memberShare(trip, you)) },
    { label: "Paid in", value: money(you.paid) },
    {
      label: overdue ? "Left to pay · overdue" : "Left to pay",
      value: money(owes),
      danger: overdue > 0,
    },
  ];

  return (
    <SectionCard
      title="Your share"
      action={
        paidUp ? (
          <Badge tone="success">Paid in full</Badge>
        ) : (
          <Button
            size="sm"
            disabled={!!blocked}
            onClick={() => {
              setNotice("");
              setOpen(true);
            }}
          >
            Pay in
          </Button>
        )
      }
    >
      <dl className="flex flex-col gap-2.5 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-3">
            <dt className={row.danger ? "text-red-600" : "text-slate-500"}>
              {row.label}
            </dt>
            <dd className="text-right tabular-nums text-slate-900">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      {blocked && (
        <p className="mt-3 text-xs text-pretty text-slate-500">{blocked}</p>
      )}
      <Notice text={notice} />
      <PayInDialog
        trip={trip}
        you={you}
        open={open}
        onOpenChange={setOpen}
        onPaid={setNotice}
      />
    </SectionCard>
  );
};

/** Why you can't spend from the wallet right now, or null when you can. */
function spendBlocked(trip: Trip) {
  if (trip.walletFrozen) return "The wallet is frozen";
  if (trip.status === "settled" || trip.status === "cancelled") {
    return `This trip is ${trip.status}`;
  }
  if (trip.walletBalance <= 0) return "There's nothing in the wallet yet";
  return null;
}

const SpendingRules = ({ trip }: { trip: Trip }) => {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const blocked = spendBlocked(trip);
  const limit = trip.wallet?.coOrganizerSpendLimit ?? null;
  const rows = [
    {
      label:
        trip.myRole === "organizer"
          ? "You approve bookings above"
          : "The organizer approves bookings above",
      value:
        trip.approvalThreshold === null
          ? "Not set"
          : trip.approvalThreshold
            ? formatMoney(trip.approvalThreshold, trip.currency)
            : "Every booking",
    },
    {
      label: "Co-organizers can spend up to",
      value:
        limit === null
          ? "No limit"
          : limit
            ? formatMoney(limit, trip.currency)
            : "Nothing",
    },
    { label: "Currencies accepted", value: trip.currencies.join(", ") },
  ];
  return (
    <SectionCard
      title="Spending rules"
      action={
        <Button
          size="sm"
          variant="outline"
          disabled={!!blocked}
          title={blocked ?? undefined}
          onClick={() => {
            setNotice("");
            setOpen(true);
          }}
        >
          Record a spend
        </Button>
      }
    >
      <dl className="flex flex-col gap-2.5 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-3">
            <dt className="text-slate-500">{row.label}</dt>
            <dd className="text-right tabular-nums text-slate-900">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      {blocked && (
        <p className="mt-3 text-xs text-slate-500">
          {blocked}, so nothing can be spent from it.
        </p>
      )}
      <Notice text={notice} />
      <SpendDialog
        trip={trip}
        open={open}
        onOpenChange={setOpen}
        onRecorded={setNotice}
      />
    </SectionCard>
  );
};

const infoCards = (trip: Trip) => [
  {
    title: "One shared pot",
    text: "Everyone pays into the trip wallet. You book from it, so nobody fronts money.",
  },
  {
    title: "Pay on a schedule",
    text: "Split the share into a deposit and installments, each with its own due date.",
  },
  {
    title: "Any currency",
    text: `Members pay from their wallet in any currency you accept. It converts to ${trip.currency} instantly.`,
  },
];

const WalletEmpty = ({
  trip,
  onStart,
}: {
  trip: Trip;
  onStart: (start: SetupStart) => void;
}) => {
  const locked = lockedReason(trip);
  const tooLate = !!trip.startDate && daysUntil(trip.startDate) <= 0;
  const blocked = !!locked || tooLate;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Group wallet"
        description="Pool money for bookings and shared costs"
      />
      <FrozenNotice trip={trip} />
      <StatGroup stats={walletStats(trip)} />

      <section className="flex flex-col items-center rounded-xl border border-slate-200 px-6 py-16 text-center sm:py-20">
        <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Wallet className="size-5" />
        </span>
        <h2 className="mt-4 font-semibold text-slate-900">
          Set up the group wallet
        </h2>
        <p className="mt-2 max-w-sm text-sm text-pretty text-slate-500">
          {locked ??
            (tooLate
              ? "This trip has already started, so there's no time left for a payment schedule."
              : "Choose how much each person pays and when. Members pay from their BRDRS Wallet, in their own currency.")}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Button disabled={blocked} onClick={() => onStart("blank")}>
            Set up wallet
          </Button>
          {trip.budgetPerPerson > 0 && (
            <Button
              variant="outline"
              disabled={blocked}
              onClick={() => onStart("budget")}
            >
              Use trip budget ·{" "}
              {formatMoney(trip.budgetPerPerson, trip.currency)} each
            </Button>
          )}
        </div>
      </section>

      <ul className="grid gap-5 md:grid-cols-3">
        {infoCards(trip).map((card) => (
          <li
            key={card.title}
            className="rounded-xl border border-slate-200 p-5"
          >
            <h3 className="font-semibold text-slate-900">{card.title}</h3>
            <p className="mt-1.5 text-sm text-slate-500">{card.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
};
