import { useEffect, useState, type ReactNode } from "react";
import { Wallet } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field } from "@/components/form/Field";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatGroup, type Stat } from "@/components/ui/StatGroup";
import { useAction } from "@/hooks/useAction";
import { useZodForm, type FieldErrors } from "@/hooks/useZodForm";
import {
  CURRENCY_SYMBOLS,
  daysUntil,
  formatMoney,
  groupDigits,
  onlyDigits,
  plural,
} from "@/lib/format";
import {
  NO_PIN_MESSAGE,
  walletSchema,
  type WalletFormValues,
} from "@/lib/schemas/money";
import {
  canChangeMoney,
  memberOverdue,
  memberOwes,
  memberShare,
  tripStats,
} from "@/lib/trip-stats";
import { ApiError } from "@/services/api/client";
import type { AuthUser } from "@/services/session";
import { useAuth } from "@/stores/auth-context";
import { useTrips } from "@/stores/trips-context";
import type { Member, Trip } from "@/types/trip";
import { PayInDialog } from "./PayInDialog";
import { SpendDialog } from "./SpendDialog";
import { useTripOutlet } from "./trip-outlet";
import {
  AmountFields,
  ScheduleFields,
  WhoPaysList,
  type SetValue,
} from "./wallet/WalletFields";
import {
  initialValues,
  sameValues,
  savedWallet,
  type SetupStart,
} from "./wallet/wallet-form";
import { WalletSetupDialog } from "./wallet/WalletSetupDialog";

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

  const noteSaved = (text: string) =>
    setSaved(({ count }) => ({ text, count: count + 1 }));

  if (!trip.wallet) {
    return (
      <>
        <WalletEmpty trip={trip} onStart={setStart} />
        <WalletSetupDialog
          trip={trip}
          start={start}
          onClose={() => setStart(null)}
          onDone={() => {
            setStart(null);
            noteSaved("Wallet set up");
          }}
        />
      </>
    );
  }
  return (
    <WalletForm
      // A new form after each save, filled in from what was saved.
      key={`${trip.id}-${saved.count}`}
      trip={trip}
      notice={saved.text}
      onSaved={noteSaved}
    />
  );
};

/** Changes to a wallet that's already set up. */
const WalletForm = ({
  trip,
  notice,
  onSaved,
}: {
  trip: Trip;
  /** Says the last save worked. */
  notice: string;
  onSaved: (notice: string) => void;
}) => {
  const { saveWallet, pauseAutoCharge } = useTrips();
  const { pending, error, run } = useAction();
  const pausing = useAction();
  const [pauseNotice, setPauseNotice] = useState("");
  const latest = initialValues(trip);
  const [base, setBase] = useState(latest);
  const { values, errors, setValue, setValues, validate } =
    useZodForm<WalletFormValues>(latest);

  // Follow changes made elsewhere, unless there are edits here to lose.
  if (!sameValues(base, latest)) {
    if (sameValues(values, base)) setValues(latest);
    setBase(latest);
  }

  const locked = lockedReason(trip);
  const dirty = !sameValues(values, latest);
  const paused = !!trip.wallet?.autoChargePaused;
  // Pausing only matters while auto-charge is on.
  const canPause = !!trip.wallet?.autoCharge && !locked;

  /** Saves straight away, leaving any edits on the page unsaved. */
  const togglePause = async () => {
    setPauseNotice("");
    const done = await pausing.run(
      async () => {
        const saved = savedWallet(trip);
        if ("problem" in saved) {
          throw new ApiError(
            `Fix the wallet and save it first. ${saved.problem}`,
            400,
          );
        }
        await pauseAutoCharge(trip, saved.input, !paused);
      },
      `We couldn't ${paused ? "resume" : "pause"} auto-charge. Try again.`,
    );
    if (done) {
      setPauseNotice(paused ? "Auto-charge resumed" : "Auto-charge paused");
    }
  };

  const submit = async () => {
    const data = validate(walletSchema(trip));
    if (!data) return;
    const done = await run(
      () => saveWallet(trip, data),
      "We couldn't save every change. Check them and try again.",
    );
    if (done) onSaved("Changes saved");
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
              className={
                notice || pauseNotice ? "text-sm text-green-700" : "sr-only"
              }
            >
              {notice || pauseNotice}
            </span>
            {canPause && (
              <Button
                type="button"
                variant="outline"
                isLoading={pausing.pending}
                onClick={() => void togglePause()}
              >
                {paused ? "Resume auto-charge" : "Pause auto-charge"}
              </Button>
            )}
            <Button
              type="submit"
              form="wallet-form"
              disabled={!dirty || !!locked}
              isLoading={pending}
            >
              Save changes
            </Button>
          </>
        }
      />

      <FrozenNotice trip={trip} />
      {paused && trip.wallet?.autoCharge && (
        <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          Auto-charge is paused. Nobody is charged on due dates until it's
          resumed, and who turned it on stays as it is.
        </p>
      )}
      <FormAlert message={pausing.error} />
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
          <YourShareCard trip={trip} />
          <WhoPaysCard
            trip={trip}
            required={values.required}
            error={errors.required}
            disabled={!!locked || pending}
            onChange={(ids) => setValue("required", ids)}
          />
          {trip.wallet && (
            <SpendingRules
              trip={trip}
              limitField={
                trip.myRole === "organizer" ? (
                  <Field
                    label="Co-organizers can spend up to"
                    hint="At once, from the wallet. Leave empty for no limit. Saved with your other changes."
                    error={errors.spendLimit}
                  >
                    {(control) => (
                      <AffixInput
                        {...control}
                        data-field="spendLimit"
                        prefix={CURRENCY_SYMBOLS[trip.currency]}
                        inputMode="numeric"
                        placeholder="No limit"
                        disabled={!!locked || pending}
                        value={groupDigits(values.spendLimit)}
                        onChange={(v) => setValue("spendLimit", onlyDigits(v))}
                      />
                    )}
                  </Field>
                ) : undefined
              }
            />
          )}
        </div>
      </div>
    </div>
  );
};

const ContributionsCard = (props: {
  trip: Trip;
  values: WalletFormValues;
  errors: FieldErrors<WalletFormValues>;
  setValue: SetValue;
}) => (
  <SectionCard title="Contributions">
    <div className="flex flex-col gap-5">
      <AmountFields {...props} />
      <ScheduleFields {...props} />
    </div>
  </SectionCard>
);

const WhoPaysCard = (props: {
  trip: Trip;
  required: string[];
  error?: string;
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) => (
  <SectionCard
    title="Who must pay in"
    action={
      <span className="text-sm text-slate-500">
        {props.required.length} required
      </span>
    }
  >
    <WhoPaysList {...props} />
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

const SpendingRules = ({
  trip,
  limitField,
}: {
  trip: Trip;
  /** The organizer's field for the co-organizer limit. */
  limitField?: ReactNode;
}) => {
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
    ...(limitField
      ? []
      : [
          {
            label: "Co-organizers can spend up to",
            value:
              limit === null
                ? "No limit"
                : limit
                  ? formatMoney(limit, trip.currency)
                  : "Nothing",
          },
        ]),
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
      {limitField && <div className="mt-4">{limitField}</div>}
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
          Set up the wallet for {trip.name}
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
              Start from the budget:{" "}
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
