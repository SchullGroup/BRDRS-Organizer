import { useEffect, useState, type ReactNode } from "react";
import { Check, Lock, X } from "lucide-react";
import { RadioOption } from "@/components/form/RadioOption";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  formatMoney,
  formatMoneyShort,
  formatWeekdayDate,
  plural,
} from "@/lib/format";
import {
  lockBookingsSchema,
  walletNeeded,
  type LockBookingsValues,
} from "@/lib/schemas/bookings";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/services/api/client";
import type { LockCheck, LockPreview } from "@/services/itinerary";
import { useTrips } from "@/stores/trips-context";
import type { Plan, Trip } from "@/types/trip";

interface LockBookingsDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Plans waiting to be locked; those you can lock are ticked when it opens. */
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
    {/* Mounted only while open, so it checks the bookings afresh each time. */}
    <LockPreviewLoader
      trip={trip}
      plans={plans}
      onDone={() => onOpenChange(false)}
    />
  </Dialog>
);

const CHECK_ICON: Record<LockCheck["state"], ReactNode> = {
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

/** Asks the backend what locking would cost before showing the form. */
const LockPreviewLoader = ({
  trip,
  plans,
  onDone,
}: {
  trip: Trip;
  plans: Plan[];
  onDone: () => void;
}) => {
  const { previewLock } = useTrips();
  const [preview, setPreview] = useState<LockPreview | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  // The plans' IDs, so a new array with the same plans doesn't ask again.
  const planIds = plans.map((p) => p.id).join(",");

  useEffect(() => {
    if (!planIds) return;
    let current = true;
    previewLock(trip.id, planIds.split(",")).then(
      (loaded) => current && setPreview(loaded),
      (failure: unknown) =>
        current &&
        setError(
          errorMessage(failure, "We couldn't check these bookings. Try again."),
        ),
    );
    return () => {
      current = false;
    };
  }, [previewLock, trip.id, planIds, attempt]);

  if (!plans.length) {
    return (
      <div className="mt-5 flex flex-col gap-5">
        <p className="text-sm text-slate-600">
          Nothing is waiting to be locked.
        </p>
        <Button className="self-end" onClick={onDone}>
          Done
        </Button>
      </div>
    );
  }
  if (error) {
    return (
      <div className="mt-5 flex flex-col gap-5">
        <FormAlert message={error} />
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setError("");
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }
  if (!preview) {
    return (
      <p
        role="status"
        className="mt-5 py-10 text-center text-sm text-slate-500"
      >
        Checking the wallet and suppliers…
      </p>
    );
  }
  return (
    <LockForm trip={trip} plans={plans} preview={preview} onDone={onDone} />
  );
};

const LockForm = ({
  trip,
  plans,
  preview,
  onDone,
}: {
  trip: Trip;
  plans: Plan[];
  preview: LockPreview;
  onDone: () => void;
}) => {
  const { lockBookings } = useTrips();
  const { pending, error, run } = useAction();
  const [failures, setFailures] = useState<string[]>([]);
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const quoteOf = (plan: Plan) =>
    preview.quotes.find((q) => q.planId === plan.id);
  // Only plans the backend quoted, and you're allowed to lock.
  const lockable = plans.filter((p) => {
    const quote = quoteOf(p);
    return quote && !quote.blockedReason;
  });
  const { values, errors, setValue, validate } = useZodForm<LockBookingsValues>(
    { planIds: lockable.map((p) => p.id), mode: "now" },
  );

  // After a partial lock the trip reloads, and locked plans drop out.
  const selected = values.planIds.filter((id) =>
    lockable.some((p) => p.id === id),
  );
  const needed = walletNeeded(preview, selected);
  const shared = preview.quotes
    .filter((q) => !q.fromWallet && selected.includes(q.planId))
    .reduce((sum, q) => sum + q.amount, 0);
  const walletCheck: LockCheck = {
    id: "wallet",
    state: needed <= preview.available ? "done" : "blocked",
    label:
      needed <= preview.available
        ? "Wallet covers these bookings"
        : "Wallet is short",
    detail: `${money(preview.available)} available · ${money(needed)} needed`,
  };
  const checks = [walletCheck, ...preview.checks];

  const submit = async () => {
    const data = validate(lockBookingsSchema(trip, preview));
    if (!data) return;
    setFailures([]);
    let failed: string[] = [];
    const done = await run(async () => {
      const result = await lockBookings(trip.id, data.planIds, data.mode);
      failed = result.failed.map((f) => `${f.title}: ${f.reason}`);
    }, "We couldn't lock the bookings. Try again.");
    if (!done) return;
    // The rest are locked; keep the dialog open to say which weren't.
    if (failed.length) setFailures(failed);
    else onDone();
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <FormAlert message={error} />
      {failures.length > 0 && (
        <div
          role="alert"
          className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          <p>The rest were locked, but these couldn't be:</p>
          <ul className="mt-1 list-disc pl-5">
            {failures.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
        </div>
      )}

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
        {plans.map((plan) => {
          const quote = quoteOf(plan);
          const blocked =
            quote?.blockedReason ?? (quote ? null : "Not ready to lock");
          const checked = values.planIds.includes(plan.id);
          const each =
            quote?.pricePerPerson != null
              ? `${money(quote.pricePerPerson)} each`
              : null;
          const detail = [
            formatWeekdayDate(plan.date),
            plural(quote?.going ?? plan.going, "person", "people"),
            plan.bookingRef ?? each,
            quote && !quote.fromWallet ? "split between them" : null,
          ].filter(Boolean);
          return (
            <label
              key={plan.id}
              className={cn(
                "flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-3",
                blocked ? "cursor-not-allowed bg-slate-50" : "cursor-pointer",
                !checked && !blocked && "bg-slate-50",
              )}
            >
              <input
                type="checkbox"
                data-field={plan.id === lockable[0]?.id ? "planIds" : undefined}
                checked={checked}
                disabled={!!blocked}
                onChange={() =>
                  setValue(
                    "planIds",
                    checked
                      ? values.planIds.filter((id) => id !== plan.id)
                      : [...values.planIds, plan.id],
                  )
                }
                className="size-4.5 shrink-0 cursor-pointer accent-blue-500 disabled:cursor-not-allowed"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] text-slate-900">
                  {plan.title}
                </span>
                <span className="block text-xs text-slate-500">
                  {blocked ?? detail.join(" · ")}
                </span>
              </span>
              {quote?.youApprove && (
                <Badge tone="danger" className="hidden sm:inline-flex">
                  Over{" "}
                  {formatMoneyShort(trip.approvalThreshold ?? 0, trip.currency)}{" "}
                  limit · you approve
                </Badge>
              )}
              <span className="shrink-0 text-[15px] font-semibold tabular-nums text-slate-900">
                {money(quote?.amount ?? plan.total)}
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
          description={preview.modes.now}
        />
        <RadioOption
          name="mode"
          value="auto"
          checked={values.mode === "auto"}
          onChange={() => setValue("mode", "auto")}
          label="Wait for everyone, then lock automatically"
          description={preview.modes.auto}
        />
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <p className="mr-auto text-[15px] text-slate-600">
          {values.mode === "now" ? "Charged from wallet" : "Will charge"}{" "}
          <span className="font-semibold tabular-nums text-slate-900">
            {money(needed)}
          </span>
          {shared > 0 && (
            <span className="block text-xs text-slate-500">
              and {money(shared)} split on the ledger
            </span>
          )}
        </p>
        <Button type="button" variant="outline" onClick={onDone}>
          {failures.length ? "Close" : "Cancel"}
        </Button>
        <Button type="submit" isLoading={pending}>
          {values.mode === "now"
            ? `Lock ${plural(selected.length, "booking")}`
            : `Schedule ${plural(selected.length, "booking")}`}
        </Button>
      </div>
    </form>
  );
};
