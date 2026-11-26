import type { ReactNode } from "react";
import { Check, Lock, X } from "lucide-react";
import { RadioOption } from "@/components/form/RadioOption";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useZodForm } from "@/hooks/useZodForm";
import {
  daysUntil,
  formatNaira,
  formatNairaShort,
  formatShortDate,
  formatWeekdayDate,
  plural,
  shortName,
} from "@/lib/format";
import {
  lockBookingsSchema,
  type LockBookingsValues,
} from "@/lib/schemas/bookings";
import {
  autoLockDate,
  memberOverdue,
  planNeedsApproval,
  planTotal,
  tripStats,
} from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Plan, Trip } from "@/types/trip";

interface LockBookingsDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Held plans to offer; all are ticked when it opens. */
  plans: Plan[];
}

export const LockBookingsDialog = ({
  trip,
  open,
  onOpenChange,
  plans,
}: LockBookingsDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<Lock className="size-5" />}
    title="Lock & finalize bookings"
    description="Confirms with suppliers and charges the group wallet. Members can't change locked plans."
    className="max-w-150"
  >
    <LockForm trip={trip} plans={plans} onDone={() => onOpenChange(false)} />
  </Dialog>
);

type CheckState = "done" | "attention" | "blocked";

const CHECK_ICON: Record<CheckState, ReactNode> = {
  done: (
    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-green-50 text-green-600">
      <Check className="size-3.5" strokeWidth={2.5} />
      <span className="sr-only">OK</span>
    </span>
  ),
  attention: (
    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-amber-50 text-xs font-bold text-amber-600">
      !<span className="sr-only">Heads up</span>
    </span>
  ),
  blocked: (
    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-500">
      <X className="size-3.5" strokeWidth={2.5} />
      <span className="sr-only">Problem</span>
    </span>
  ),
};

function lockChecks(trip: Trip, needed: number) {
  const checks: {
    id: string;
    state: CheckState;
    label: string;
    detail: string;
  }[] = [];
  const balance = `${formatNaira(trip.walletBalance)} available · ${formatNaira(needed)} needed`;
  checks.push(
    needed <= trip.walletBalance
      ? {
          id: "wallet",
          state: "done",
          label: "Wallet covers these bookings",
          detail: balance,
        }
      : {
          id: "wallet",
          state: "blocked",
          label: "Wallet is short",
          detail: balance,
        },
  );

  const undecided = trip.members.filter(
    (m) => m.rsvp === "maybe" || m.rsvp === "pending",
  );
  const rsvpOpen = !!trip.rsvpDeadline && daysUntil(trip.rsvpDeadline) >= 0;
  if (rsvpOpen && trip.rsvpDeadline) {
    const who = undecided
      .slice(0, 2)
      .map((m) =>
        m.rsvp === "maybe"
          ? `${m.name.split(" ")[0]} is still a maybe`
          : `${m.name.split(" ")[0]} hasn't answered`,
      );
    checks.push({
      id: "rsvp",
      state: "attention",
      label: "RSVPs still open",
      detail: [`Closes ${formatWeekdayDate(trip.rsvpDeadline)}`, ...who].join(
        " · ",
      ),
    });
  } else {
    checks.push({
      id: "rsvp",
      state: "done",
      label: "RSVPs closed",
      detail: `${tripStats(trip).going} going`,
    });
  }

  const overdue = trip.members.filter((m) => memberOverdue(trip, m) > 0);
  const lastDue = trip.paymentSchedule
    .map((i) => i.dueDate)
    .filter((d) => daysUntil(d) <= 0)
    .sort()
    .at(-1);
  for (const member of overdue) {
    checks.push({
      id: `overdue-${member.id}`,
      state: "blocked",
      label: `${shortName(member.name)} hasn't paid their share`,
      detail: `${formatNaira(memberOverdue(trip, member))} overdue${lastDue ? ` since ${formatShortDate(lastDue)}` : ""}`,
    });
  }
  if (!overdue.length) {
    checks.push({
      id: "paid",
      state: "done",
      label: "Payments are up to date",
      detail: "Everyone going has paid what's due so far",
    });
  }
  return { checks, overdue };
}

const LockForm = ({
  trip,
  plans,
  onDone,
}: {
  trip: Trip;
  plans: Plan[];
  onDone: () => void;
}) => {
  const { lockBookings } = useTrips();
  const lockDate = autoLockDate(trip);
  const { values, errors, setValue, validate } = useZodForm<LockBookingsValues>(
    {
      planIds: plans.map((p) => p.id),
      mode: "now",
    },
  );

  const selected = plans.filter((p) => values.planIds.includes(p.id));
  const needed = selected.reduce((sum, p) => sum + planTotal(p), 0);
  const { checks, overdue } = lockChecks(trip, needed);
  const firstOverdue = overdue[0]?.name.split(" ")[0];

  const submit = () => {
    const data = validate(lockBookingsSchema(trip));
    if (!data) return;
    lockBookings(trip.id, data.planIds, data.mode);
    onDone();
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <ul className="flex flex-col gap-3 rounded-xl bg-slate-50 p-4">
        {checks.map((check) => (
          <li key={check.id} className="flex items-start gap-3">
            {CHECK_ICON[check.state]}
            <div className="min-w-0">
              <p className="text-[15px] text-slate-900">{check.label}</p>
              <p className="text-xs text-slate-500">{check.detail}</p>
            </div>
          </li>
        ))}
      </ul>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-slate-700">
          Bookings to lock
        </legend>
        {plans.map((plan, index) => {
          const checked = values.planIds.includes(plan.id);
          return (
            <label
              key={plan.id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3",
                checked ? "border-slate-200" : "border-slate-200 bg-slate-50",
              )}
            >
              <input
                type="checkbox"
                data-field={index === 0 ? "planIds" : undefined}
                checked={checked}
                onChange={() =>
                  setValue(
                    "planIds",
                    checked
                      ? values.planIds.filter((id) => id !== plan.id)
                      : [...values.planIds, plan.id],
                  )
                }
                className="size-4.5 shrink-0 cursor-pointer accent-blue-500"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] text-slate-900">
                  {plan.title}
                </span>
                <span className="block text-xs text-slate-500">
                  {formatWeekdayDate(plan.date)} ·{" "}
                  {plural(plan.going, "person", "people")} ·{" "}
                  {plan.bookingRef ??
                    `${formatNaira(plan.pricePerPerson)} each`}
                </span>
              </span>
              {planNeedsApproval(trip, plan) && (
                <Badge tone="danger" className="hidden sm:inline-flex">
                  Over {formatNairaShort(trip.approvalThreshold ?? 0)} limit ·
                  you approve
                </Badge>
              )}
              <span className="shrink-0 text-[15px] font-semibold tabular-nums text-slate-900">
                {formatNaira(planTotal(plan))}
              </span>
            </label>
          );
        })}
        {errors.planIds && (
          <p role="alert" className="text-xs text-red-600">
            {errors.planIds}
          </p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">When to lock</legend>
        <RadioOption
          name="mode"
          value="now"
          checked={values.mode === "now"}
          onChange={() => setValue("mode", "now")}
          label="Lock now"
          description={
            firstOverdue
              ? `The wallet covers ${firstOverdue}'s part until they pay. The balance stays on the ledger.`
              : "Bookings are confirmed with suppliers straight away."
          }
        />
        <RadioOption
          name="mode"
          value="auto"
          checked={values.mode === "auto"}
          onChange={() => setValue("mode", "auto")}
          disabled={!lockDate}
          label="Wait for everyone, then lock automatically"
          description={
            lockDate
              ? `Locks on ${formatShortDate(lockDate)} if all payments clear. Holds may expire.`
              : "No payment date is coming up to wait for."
          }
        />
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <p className="mr-auto text-[15px] text-slate-600">
          {values.mode === "now" ? "Charged from wallet" : "Will charge"}{" "}
          <span className="font-semibold tabular-nums text-slate-900">
            {formatNaira(needed)}
          </span>
        </p>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">
          {values.mode === "now"
            ? `Lock ${plural(selected.length, "booking")}`
            : `Schedule ${plural(selected.length, "booking")}`}
        </Button>
      </div>
    </form>
  );
};
