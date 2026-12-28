import { useEffect, useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { RadioOption } from "@/components/form/RadioOption";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  formatMoney,
  formatWeekdayDate,
  plain,
  plural,
} from "@/components/format";
import {
  lockBookingsSchema,
  walletNeeded,
  type LockBookingsValues,
} from "@/lib/schemas/bookings";
import { Loading, Notice } from "@/kit/kit";
import { toast } from "@/kit/toast";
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
    title="Lock bookings"
    description="This books them for good and pays from the group wallet. A locked plan can’t be changed."
    className="wide"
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
    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-(--good-bg) text-(--good)">
      <Check className="size-4" strokeWidth={2.5} />
      <span className="sr-only">OK</span>
    </span>
  ),
  attention: (
    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-(--warn-bg) text-[15px] font-bold text-(--warn)">
      !<span className="sr-only">Heads up</span>
    </span>
  ),
  blocked: (
    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-(--bad-bg) text-(--bad)">
      <X className="size-4" strokeWidth={2.5} />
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
          errorMessage(failure, "We couldn’t check these bookings. Try again."),
        ),
    );
    return () => {
      current = false;
    };
  }, [previewLock, trip.id, planIds, attempt]);

  if (!plans.length) {
    return (
      <div className="mt-6 flex flex-col gap-6">
        <p>Nothing is waiting to be locked.</p>
        <div className="o-foot">
          <Button onClick={onDone}>Done</Button>
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="mt-6 flex flex-col gap-6">
        <FormAlert message={error} />
        <div className="o-foot">
          <Button
            onClick={() => {
              setError("");
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
          <Button variant="outline" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }
  if (!preview) {
    return <Loading>Checking the wallet and the places…</Loading>;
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
        ? "There’s enough in the wallet"
        : "There isn’t enough in the wallet",
    detail: `It has ${money(preview.available)} and these need ${money(needed)}`,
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
    }, "We couldn’t lock the bookings. Try again.");
    if (!done) return;
    // The rest are locked; keep the dialog open to say which weren't.
    if (failed.length) setFailures(failed);
    else {
      onDone();
      toast(
        data.mode === "now" ? "Bookings locked" : "They’ll lock by themselves",
      );
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-6 flex flex-col gap-6"
    >
      <FormAlert message={error} />
      {failures.length > 0 && (
        <Notice alert tone="bad" title="Some couldn’t be locked">
          <ul className="grid grid-cols-1 gap-1">
            {failures.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
          The rest are locked.
        </Notice>
      )}

      <ul className="flex flex-col gap-4 rounded-(--r) bg-(--raise) p-5">
        {checks.map((check) => (
          <li key={check.id} className="flex items-start gap-3">
            {CHECK_ICON[check.state]}
            <div className="min-w-0">
              <p className="font-semibold">{check.label}</p>
              <p className="text-[15px] text-(--soft)">{plain(check.detail)}</p>
            </div>
          </li>
        ))}
      </ul>

      <fieldset className="min-w-0 flex flex-col gap-2">
        <legend className="o-label mb-3">What to lock</legend>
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
            quote && !quote.fromWallet ? "everyone pays their own" : null,
          ].filter(Boolean);
          return (
            <label key={plan.id} className="o-choice items-center">
              <input
                type="checkbox"
                className="o-tick"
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
              />
              <span className="min-w-0 flex-1">
                <b className="block font-semibold">{plan.title}</b>
                <span className="block text-[14.5px] text-(--soft)">
                  {blocked ?? detail.join(", ")}
                </span>
                {quote?.youApprove && (
                  <span className="block text-[14.5px] font-semibold text-(--warn)">
                    Over the {money(trip.approvalThreshold ?? 0)} limit. Locking
                    it counts as your yes.
                  </span>
                )}
              </span>
              <b className="shrink-0 font-semibold tabular-nums">
                {money(quote?.amount ?? plan.total)}
              </b>
            </label>
          );
        })}
        {errors.planIds && (
          <p role="alert" className="o-err">
            {errors.planIds}
          </p>
        )}
      </fieldset>

      <fieldset className="min-w-0 flex flex-col gap-3">
        <legend className="sr-only">When to lock</legend>
        <RadioOption
          name="mode"
          value="now"
          checked={values.mode === "now"}
          onChange={() => setValue("mode", "now")}
          label="Lock them now"
          description={preview.modes.now}
        />
        <RadioOption
          name="mode"
          value="auto"
          checked={values.mode === "auto"}
          onChange={() => setValue("mode", "auto")}
          label="Wait for everyone, then lock"
          description={preview.modes.auto}
        />
      </fieldset>

      <div className="o-total">
        <span>
          {values.mode === "now"
            ? "Comes out of the group wallet"
            : "Will come out of the group wallet"}
          {shared > 0 && (
            <span className="block text-[14.5px]">
              Another {money(shared)} is split between the people going
            </span>
          )}
        </span>
        <b>{money(needed)}</b>
      </div>
      <div className="o-foot">
        <Button type="submit" isLoading={pending}>
          {values.mode === "now"
            ? `Lock ${plural(selected.length, "booking")}`
            : `Lock ${plural(selected.length, "booking")} later`}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          {failures.length ? "Close" : "Cancel"}
        </Button>
      </div>
    </form>
  );
};
