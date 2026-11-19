import { useEffect, useState } from "react";
import { Plus, Wallet, X } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { ToggleRow } from "@/components/form/ToggleRow";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/SectionCard";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { StatGroup, type Stat } from "@/components/ui/StatGroup";
import { Switch } from "@/components/ui/Switch";
import { useZodForm } from "@/hooks/useZodForm";
import {
  daysUntil,
  formatNaira,
  groupDigits,
  onlyDigits,
  parseISODate,
  plural,
  startOfToday,
  toISODate,
} from "@/lib/format";
import {
  installmentProblems,
  walletSchema,
  type InstallmentDraft,
  type WalletFormValues,
} from "@/lib/schemas/money";
import {
  memberOverdue,
  memberOwes,
  requiredMembers,
  tripStats,
} from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Member, Trip } from "@/types/trip";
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
      amount: String(perPerson - half),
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
      autoCharge: trip.wallet.autoCharge,
      autoRemind: trip.wallet.autoRemind,
    };
  }

  const perPerson = start === "budget" ? trip.budgetPerPerson : 0;
  return {
    mode: "same",
    perPerson: perPerson ? String(perPerson) : "",
    shares: shares(perPerson),
    required,
    schedule: perPerson ? suggestedSchedule(trip, perPerson) : [blankRow()],
    autoCharge: true,
    autoRemind: true,
  };
}

const digits = (value: string) => Number(value) || 0;

/** Stats from the saved trip, not the draft. */
function walletStats(trip: Trip): Stat[] {
  const stats = tripStats(trip);
  if (!trip.wallet) {
    return [
      { label: "Collected", value: formatNaira(stats.collected), hint: "—" },
      { label: "Target", value: "Not set", hint: "—" },
      { label: "Spent on bookings", value: formatNaira(0), hint: "—" },
      { label: "Available", value: formatNaira(trip.walletBalance), hint: "—" },
    ];
  }
  const required = requiredMembers(trip).length;
  const spent = Math.max(0, stats.collected - trip.walletBalance);
  const bookings =
    trip.plans.filter((p) => p.status === "locked").length +
    trip.splits.filter((s) => s.fromWallet).length;
  return [
    {
      label: "Collected",
      value: formatNaira(stats.collected),
      hint: `${stats.collectedPercent}% of target`,
    },
    {
      label: "Target",
      value: formatNaira(stats.target),
      hint: plural(required, "person", "people"),
    },
    {
      label: "Spent on bookings",
      value: formatNaira(spent),
      hint: plural(bookings, "booking"),
    },
    {
      label: "Available",
      value: formatNaira(trip.walletBalance),
      hint: trip.walletBalance > 0 ? "Ready to spend" : "Nothing to spend",
      hintTone: trip.walletBalance > 0 ? "positive" : "muted",
    },
  ];
}

export const WalletPage = () => {
  const trip = useTripOutlet();
  const [start, setStart] = useState<SetupStart | null>(null);

  if (!trip.wallet && !start) {
    return <WalletEmpty trip={trip} onStart={setStart} />;
  }
  return (
    <WalletForm
      key={`${trip.id}-${start}`}
      trip={trip}
      start={start ?? undefined}
      onCancel={() => setStart(null)}
    />
  );
};

const WalletForm = ({
  trip,
  start,
  onCancel,
}: {
  trip: Trip;
  start?: SetupStart;
  onCancel: () => void;
}) => {
  const { saveWallet, setAutoCharge } = useTrips();
  const { values, errors, setValue, validate } = useZodForm<WalletFormValues>(
    initialValues(trip, start),
  );
  const [saved, setSaved] = useState<string | null>(null);
  const settingUp = !trip.wallet;
  const dirty =
    settingUp || JSON.stringify(values) !== JSON.stringify(initialValues(trip));

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(null), 3000);
    return () => clearTimeout(timer);
  }, [saved]);

  const submit = () => {
    const data = validate(walletSchema(trip));
    if (!data) return;
    saveWallet(trip.id, data);
    setSaved(settingUp ? "Wallet set up" : "Changes saved");
  };

  const autoChargeOn = trip.wallet?.autoCharge ?? false;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Group wallet"
        description="Contribution amounts, deadlines and who pays in"
        actions={
          <>
            <span role="status" className="text-sm text-green-700">
              {saved ?? ""}
            </span>
            {settingUp ? (
              <Button variant="outline" onClick={onCancel}>
                Cancel
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => {
                  setAutoCharge(trip.id, !autoChargeOn);
                  setValue("autoCharge", !autoChargeOn);
                }}
              >
                {autoChargeOn ? "Pause auto-charge" : "Resume auto-charge"}
              </Button>
            )}
            <Button type="submit" form="wallet-form" disabled={!dirty}>
              {settingUp ? "Save wallet" : "Save changes"}
            </Button>
          </>
        }
      />

      <StatGroup stats={walletStats(trip)} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <form
          id="wallet-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <ContributionsCard
            trip={trip}
            values={values}
            errors={errors}
            setValue={setValue}
          />
        </form>

        <div className="flex flex-col gap-5">
          <WhoPaysCard
            trip={trip}
            required={values.required}
            error={errors.required}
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
  const perPerson = digits(values.perPerson);
  const requiredPeople = trip.members.filter((m) =>
    values.required.includes(m.id),
  );
  const target = custom
    ? requiredPeople.reduce(
        (sum, m) => sum + digits(values.shares[m.id] ?? ""),
        0,
      )
    : perPerson * requiredPeople.length;
  const scheduleTotal = values.schedule.reduce(
    (sum, row) => sum + digits(row.amount),
    0,
  );
  const adds = scheduleTotal === perPerson && perPerson > 0;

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
                ? "The schedule is written for this amount and scales to each share"
                : undefined
            }
            error={errors.perPerson}
          >
            {(control) => (
              <AffixInput
                {...control}
                data-field="perPerson"
                prefix="₦"
                inputMode="numeric"
                placeholder="200,000"
                value={groupDigits(values.perPerson)}
                onChange={(v) => setValue("perPerson", onlyDigits(v))}
              />
            )}
          </Field>
          <Field label="Wallet target">
            {(control) => (
              <input
                {...control}
                readOnly
                value={`${formatNaira(target)} · ${requiredPeople.length} required`}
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
                      prefix="₦"
                      inputMode="numeric"
                      placeholder="200,000"
                      value={groupDigits(values.shares[member.id] ?? "")}
                      onChange={(v) =>
                        setValue("shares", {
                          ...values.shares,
                          [member.id]: onlyDigits(v),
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
              {adds
                ? `Adds up to ${formatNaira(scheduleTotal)}`
                : perPerson
                  ? `Adds up to ${formatNaira(scheduleTotal)} of ${formatNaira(perPerson)}`
                  : `Adds up to ${formatNaira(scheduleTotal)}`}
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
                      prefix="₦"
                      inputMode="numeric"
                      placeholder="100,000"
                      value={groupDigits(row.amount)}
                      onChange={(v) =>
                        setRow(row.id, { amount: onlyDigits(v) })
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

        <div className="flex flex-col gap-4 border-t border-slate-200 pt-5">
          <ToggleRow
            label="Auto-charge on due dates"
            description="From each member's BRDRS Wallet, then Card. Failed charges retry for 3 days."
            checked={values.autoCharge}
            onChange={(v) => setValue("autoCharge", v)}
          />
          <ToggleRow
            label="Automatic reminders"
            description="3 days before, on the due date, then every 3 days until paid"
            checked={values.autoRemind}
            onChange={(v) => setValue("autoRemind", v)}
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
  const status = left ? `${formatNaira(left)} left` : "paid in full";
  return {
    text: [role, status].filter(Boolean).join(" · "),
    overdue: memberOverdue(trip, member) > 0,
  };
}

const WhoPaysCard = ({
  trip,
  required,
  error,
  onChange,
}: {
  trip: Trip;
  required: string[];
  error?: string;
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
                disabled={!going}
                title={
                  going ? undefined : "Only people going can be asked to pay"
                }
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

const SpendingRules = ({ trip }: { trip: Trip }) => {
  const limit = trip.wallet?.coOrganizerSpendLimit ?? 0;
  const rows = [
    {
      label: "You approve bookings above",
      value: trip.approvalThreshold
        ? formatNaira(trip.approvalThreshold)
        : "Every booking",
    },
    {
      label: "Co-organizers can spend up to",
      value: limit ? formatNaira(limit) : "Nothing",
    },
    { label: "Currencies accepted", value: trip.currencies.join(", ") },
  ];
  return (
    <SectionCard title="Spending rules">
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
    </SectionCard>
  );
};

const INFO_CARDS = [
  {
    title: "One shared pot",
    text: "Everyone pays into the trip wallet. You book from it, so nobody fronts money.",
  },
  {
    title: "Pay on a schedule",
    text: "Split the share into a deposit and installments. Auto-charge from BRDRS Wallet or Card.",
  },
  {
    title: "Any currency",
    text: "Members abroad pay in GHS, GBP or USD. It converts to NGN instantly.",
  },
];

const WalletEmpty = ({
  trip,
  onStart,
}: {
  trip: Trip;
  onStart: (start: SetupStart) => void;
}) => {
  const tooLate = !!trip.startDate && daysUntil(trip.startDate) <= 0;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Group wallet"
        description="Pool money for bookings and shared costs"
      />
      <StatGroup stats={walletStats(trip)} />

      <section className="flex flex-col items-center rounded-xl border border-slate-200 px-6 py-16 text-center sm:py-20">
        <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Wallet className="size-5" />
        </span>
        <h2 className="mt-4 font-semibold text-slate-900">
          Set up the group wallet
        </h2>
        <p className="mt-2 max-w-sm text-sm text-pretty text-slate-500">
          {tooLate
            ? "This trip has already started, so there's no time left for a payment schedule."
            : "Choose how much each person pays and when. Members pay from their BRDRS Wallet or Card, in their own currency."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Button disabled={tooLate} onClick={() => onStart("blank")}>
            Set up wallet
          </Button>
          {trip.budgetPerPerson > 0 && (
            <Button
              variant="outline"
              disabled={tooLate}
              onClick={() => onStart("budget")}
            >
              Use trip budget · {formatNaira(trip.budgetPerPerson)} each
            </Button>
          )}
        </div>
      </section>

      <ul className="grid gap-5 md:grid-cols-3">
        {INFO_CARDS.map((card) => (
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
