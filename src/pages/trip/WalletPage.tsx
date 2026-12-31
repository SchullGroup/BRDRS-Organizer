import { useState, type ReactNode } from "react";
import { Empty, Lines, Notice } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { AffixInput } from "@/components/form/AffixInput";
import { Field } from "@/components/form/Field";
import { SaveBar } from "@/components/SaveBar";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useAction } from "@/hooks/useAction";
import { useZodForm, type FieldErrors } from "@/hooks/useZodForm";
import {
  CURRENCY_SYMBOLS,
  daysUntil,
  formatMoney,
  groupDigits,
  onlyDigits,
  plural,
} from "@/components/format";
import {
  NO_PIN_MESSAGE,
  walletSchema,
  type WalletFormValues,
} from "@/lib/schemas/money";
import {
  canChangeMoney,
  memberOwes,
  memberShare,
  tripStats,
} from "@/lib/trip-stats";
import type { AuthUser } from "@/services/session";
import { useAuth } from "@/stores/auth-context";
import { useTrips } from "@/stores/trips-context";
import type { Member, Trip } from "@/types/trip";
import { LIVE } from "@/config/env";
import { CashNotice } from "./CashNotice";
import { isLate } from "./late";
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
  type SetupStart,
} from "./wallet/wallet-form";
import { WalletSetupDialog } from "./wallet/WalletSetupDialog";

/** Why the wallet's plan can't be changed, or null when it can. */
function lockedReason(trip: Trip) {
  if (!["draft", "collecting"].includes(trip.status)) {
    return `This trip is ${trip.status}, so its wallet can’t be changed.`;
  }
  if (!canChangeMoney(trip)) {
    return "Only the organiser can change the group wallet.";
  }
  return null;
}

const FrozenNotice = ({ trip }: { trip: Trip }) =>
  trip.walletFrozen ? (
    <Notice tone="warn" title="This wallet is frozen">
      BRDRS support is looking into something. No money can go in or out until
      they’re done.
    </Notice>
  ) : null;

export const WalletPage = () => {
  const trip = useTripOutlet();
  const [start, setStart] = useState<SetupStart | null>(null);
  /** Goes up with each save. */
  const [saves, setSaves] = useState(0);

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
            setSaves((n) => n + 1);
            toast("The group wallet is ready");
          }}
        />
      </>
    );
  }
  return (
    <WalletForm
      // A new form after each save, filled in from what was saved.
      key={`${trip.id}-${saves}`}
      trip={trip}
      onSaved={() => {
        setSaves((n) => n + 1);
        toast("Changes saved");
      }}
    />
  );
};

/** What's in the wallet now, and how it got there. From the saved trip, not the draft. */
const Balance = ({ trip }: { trip: Trip }) => {
  const stats = tripStats(trip);
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const into = trip.walletBalance + trip.walletSpent + trip.walletRefunded;
  /** From people who've since said no. The target doesn't count it, but does count cash that isn't in here. */
  const extra =
    Math.round((into + trip.walletCash - stats.collected) * 100) / 100;
  const splits = trip.splits.filter((s) => s.fromWallet).length;
  const spentOn = [
    trip.walletBookings ? plural(trip.walletBookings, "booking") : null,
    splits ? plural(splits, "split") : null,
  ].filter(Boolean);
  return (
    <section
      aria-label="Balance"
      className="k-card grid gap-x-12 gap-y-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center"
    >
      <div>
        <p className="text-(--soft)">In the wallet now</p>
        <p className="mt-1 font-display text-[clamp(48px,6.4vw,84px)] leading-none font-extrabold tracking-[-0.055em] tabular-nums">
          {money(trip.walletBalance)}
        </p>
        {trip.wallet && (
          <div className="mt-6 max-w-105">
            <ProgressBar
              value={stats.target ? stats.collected / stats.target : 0}
              label="Paid in towards the target"
            />
            <p className="mt-2.5 text-[15px] text-(--soft)">
              People coming have paid {money(stats.collected)} of{" "}
              {money(stats.target)}
            </p>
          </div>
        )}
      </div>
      <Lines
        rows={[
          {
            label:
              extra > 0
                ? `Paid in, with ${money(extra)} from people not coming`
                : "Paid in",
            value: money(into),
          },
          {
            label: spentOn.length
              ? `Spent on ${spentOn.join(" and ")}`
              : "Spent",
            value: trip.walletSpent ? `−${money(trip.walletSpent)}` : money(0),
          },
          ...(trip.walletRefunded
            ? [
                {
                  label: "Sent back to people",
                  value: `−${money(trip.walletRefunded)}`,
                },
              ]
            : []),
        ]}
        total={{ label: "Left to spend", value: money(trip.walletBalance) }}
      />
    </section>
  );
};

/** Changes to a wallet that's already set up. */
const WalletForm = ({ trip, onSaved }: { trip: Trip; onSaved: () => void }) => {
  const { saveWallet, updateWallet } = useTrips();
  const { pending, error, run } = useAction();
  const pausing = useAction();
  const [spending, setSpending] = useState(false);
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
    const done = await pausing.run(
      () => updateWallet(trip, { autoChargePaused: !paused }),
      `We couldn’t ${paused ? "resume" : "pause"} auto-charge. Try again.`,
    );
    if (done) toast(paused ? "Auto-charge is back on" : "Auto-charge paused");
  };

  const submit = async () => {
    const data = validate(walletSchema(trip));
    if (!data) return;
    const done = await run(
      () => saveWallet(trip, data),
      "We couldn’t save every change. Check them and try again.",
    );
    if (done) onSaved();
  };

  const cantSpend = spendBlocked(trip);

  return (
    <div className="k-page">
      <PageHeader
        title="Group wallet"
        description="One pot for the whole trip. Everyone pays in, and you book from it."
        actions={
          <>
            <Button disabled={!!cantSpend} onClick={() => setSpending(true)}>
              Record a spend
            </Button>
            {canPause && (
              <Button
                variant="outline"
                isLoading={pausing.pending}
                onClick={() => void togglePause()}
              >
                {paused ? "Turn auto-charge back on" : "Pause auto-charge"}
              </Button>
            )}
          </>
        }
      />
      <SpendDialog trip={trip} open={spending} onOpenChange={setSpending} />

      <FrozenNotice trip={trip} />
      {paused && trip.wallet?.autoCharge && (
        <Notice tone="warn" title="Auto-charge is paused">
          Nobody is charged when a payment is due until you turn it back on.
          Everyone’s own choice stays as it is.
        </Notice>
      )}
      <FormAlert message={pausing.error} />

      <Balance trip={trip} />
      <CashNotice trip={trip} />

      {locked && (
        <Notice title="You can look, but not change anything">{locked}</Notice>
      )}
      <FormAlert message={error} />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-1 gap-5">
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
          <SpendingRules
            trip={trip}
            limitField={
              trip.myRole === "organizer" ? (
                <Field
                  label="Co-organisers can spend up to"
                  hint="In one go, from the wallet. Leave it empty for no limit."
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
        </div>

        <div className="flex flex-col gap-5">
          <YourShareCard trip={trip} />
          <WhoPaysCard
            trip={trip}
            required={values.required}
            error={errors.required}
            disabled={!!locked || pending}
            onChange={(ids) => setValue("required", ids)}
          />
        </div>
      </div>

      <SaveBar
        show={dirty && !locked}
        form="wallet-form"
        pending={pending}
        onUndo={() => setValues(latest)}
      >
        You’ve changed how people pay
      </SaveBar>
    </div>
  );
};

const ContributionsCard = (props: {
  trip: Trip;
  values: WalletFormValues;
  errors: FieldErrors<WalletFormValues>;
  setValue: SetValue;
}) => (
  <SectionCard title="How everyone pays">
    <div className="flex flex-col gap-7">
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
    title={`${plural(props.required.length, "person", "people")} paying in`}
    note="Turn someone off and we won’t ask them for a share. They can still chip in."
  >
    <WhoPaysList {...props} />
  </SectionCard>
);

/** Why you can't pay in right now, or null when you can. */
function payInBlocked(trip: Trip, you: Member, user: AuthUser | null) {
  if (you.rsvp === "declined") return "You’ve said you’re not going.";
  if (!memberOwes(trip, you)) {
    return you.rsvp === "going" && !you.exempt
      ? null
      : "You don’t have a share to pay.";
  }
  if (trip.walletFrozen)
    return "The wallet is frozen, so it can’t take payments.";
  if (trip.status === "draft") {
    return "You can pay once the trip is published.";
  }
  if (trip.status !== "collecting") {
    return `This trip is ${trip.status}, so it isn’t taking payments.`;
  }
  if (user?.hasTransactionPin === false) return NO_PIN_MESSAGE;
  return null;
}

/** What you owe the wallet yourself, and where you pay it. */
const YourShareCard = ({ trip }: { trip: Trip }) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const you = trip.members.find((m) => m.isYou);
  if (!you) return null;

  const money = (amount: number) => formatMoney(amount, trip.currency);
  const owes = memberOwes(trip, you);
  const overdue = isLate(trip, you);
  const blocked = payInBlocked(trip, you, user);
  const paidUp = !owes && !blocked;

  return (
    <SectionCard
      title="Your share"
      action={paidUp && <Badge tone="success">All paid</Badge>}
    >
      <Lines
        rows={[
          { label: "Your share", value: money(memberShare(trip, you)) },
          { label: "You’ve paid", value: money(you.paid) },
        ]}
        total={
          owes
            ? {
                label: overdue ? "Left to pay, and it’s late" : "Left to pay",
                value: money(owes),
              }
            : undefined
        }
      />
      {blocked ? (
        <p className="o-hint mt-4">{blocked}</p>
      ) : (
        !paidUp && (
          <Button className="mt-6 w-full" onClick={() => setOpen(true)}>
            Pay in
          </Button>
        )
      )}
      <PayInDialog trip={trip} you={you} open={open} onOpenChange={setOpen} />
    </SectionCard>
  );
};

/** Why you can't spend from the wallet right now, or null when you can. */
function spendBlocked(trip: Trip) {
  if (trip.walletFrozen) return "The wallet is frozen";
  if (trip.status === "settled" || trip.status === "cancelled") {
    return `This trip is ${trip.status}`;
  }
  if (trip.walletBalance <= 0) return "There’s nothing in the wallet yet";
  const can = trip.members.find((m) => m.isYou)?.can;
  if (LIVE && can && !can.includes("bookings")) {
    return "The main organiser hasn’t switched on spending for you";
  }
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
  const blocked = spendBlocked(trip);
  const limit = trip.wallet?.coOrganizerSpendLimit ?? null;
  const rows = [
    {
      label:
        trip.myRole === "organizer"
          ? "You say yes to bookings over"
          : "The organiser says yes to bookings over",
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
            label: "Co-organisers can spend up to",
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
    <SectionCard title="Spending rules">
      <Lines rows={rows} />
      {limitField && <div className="mt-6">{limitField}</div>}
      {blocked && (
        <p className="o-hint mt-4">
          {blocked}, so {LIVE ? "you can’t spend" : "nothing can be spent"} from
          it.
        </p>
      )}
    </SectionCard>
  );
};

const reasons = (trip: Trip) => [
  {
    title: "Nobody has to front the money",
    text: "Everyone pays into one pot and you book from it.",
  },
  {
    title: "It can be paid in parts",
    text: "Split the share into a deposit and the rest, each with its own date.",
  },
  {
    title: "People can pay in their own currency",
    text: `It’s turned into ${trip.currency} for you.`,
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
    <div className="k-page">
      <PageHeader
        title="Group wallet"
        description="One pot for the whole trip. Everyone pays in, and you book from it."
      />
      <FrozenNotice trip={trip} />

      <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="k-card">
          <Empty
            mood={blocked ? "asleep" : "travel"}
            title={
              blocked ? "There’s no wallet on this trip" : "Set up the wallet"
            }
            actions={
              !blocked && (
                <>
                  <Button onClick={() => onStart("blank")}>Set it up</Button>
                  {trip.budgetPerPerson > 0 && (
                    <Button variant="outline" onClick={() => onStart("budget")}>
                      Start from{" "}
                      {formatMoney(trip.budgetPerPerson, trip.currency)} each
                    </Button>
                  )}
                </>
              )
            }
          >
            {locked ??
              (tooLate
                ? "The trip has already started, so there’s no time left to collect in parts."
                : "Choose how much each person pays and when.")}
          </Empty>
        </section>
        <SectionCard title="Why use one?">
          <ul className="o-list -my-4">
            {reasons(trip).map((reason) => (
              <li key={reason.title} className="py-5">
                <b className="block font-semibold">{reason.title}</b>
                <span className="mt-0.5 block text-[15px] text-(--soft)">
                  {reason.text}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </div>
  );
};
