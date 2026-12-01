import { CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { firstName, formatMoney, plural } from "@/lib/format";
import { openPaybacks } from "@/lib/ledger";
import { openDebts, overRefunded } from "@/lib/settlement";
import { useTrips } from "@/stores/trips-context";
import type { Settlement, Trip } from "@/types/trip";

interface CloseTripDialogProps {
  trip: Trip;
  settlement: Settlement;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Spells out everything closing does before it happens. */
export const CloseTripDialog = ({
  trip,
  settlement,
  open,
  onOpenChange,
}: CloseTripDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<CircleCheck className="size-5" />}
    title="Close the trip?"
    description="You can't reopen it afterwards."
  >
    {/* Mounted only while open, so an old error doesn't come back. */}
    <CloseTrip
      trip={trip}
      settlement={settlement}
      onDone={() => onOpenChange(false)}
    />
  </Dialog>
);

const CloseTrip = ({
  trip,
  settlement,
  onDone,
}: {
  trip: Trip;
  settlement: Settlement;
  onDone: () => void;
}) => {
  const { closeTrip } = useTrips();
  const { pending, error, run } = useAction();
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const debts = openDebts(trip, settlement);
  const owed = debts.reduce((sum, debt) => sum + debt.amount, 0);
  const paybacks = openPaybacks(trip).length;
  const { amount: leftover, perMember, recipients } = settlement.leftover;
  const refunds = leftover > 0 && recipients > 0;
  const tooMuch = refunds ? overRefunded(trip, settlement) : [];

  const lines = [
    "Everyone with a BRDRS account is told the trip is settled",
    refunds
      ? `${money(leftover)} refunded to ${plural(recipients, "BRDRS Wallet")} · ${money(perMember)} each`
      : null,
    trip.trustedContacts ? "Trusted-contact safety ends for this trip" : null,
  ].filter((line): line is string => !!line);

  const warnings = [
    debts.length
      ? `${money(owed)} is still owed between people. Closing doesn't collect it${paybacks ? ", but splits can still be paid back afterwards" : ""}.`
      : null,
    tooMuch.length
      ? `${tooMuch.map((m) => firstName(m.name)).join(", ")} paid in less than the ${money(perMember)} they'd get back. The leftover is split evenly, whatever each person paid.`
      : null,
  ].filter((line): line is string => !!line);

  return (
    <div className="mt-5 flex flex-col gap-4">
      <ul className="flex flex-col gap-2.5">
        {lines.map((line) => (
          <li key={line} className="flex gap-2.5 text-[15px] text-slate-700">
            <span
              aria-hidden
              className="mt-2 size-1.5 shrink-0 rounded-full bg-slate-400"
            />
            {line}
          </li>
        ))}
      </ul>
      {warnings.map((line) => (
        <p
          key={line}
          className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800"
        >
          {line}
        </p>
      ))}
      <FormAlert message={error} />
      <div className="mt-2 flex flex-wrap justify-end gap-3">
        <Button variant="outline" disabled={pending} onClick={onDone}>
          Cancel
        </Button>
        <Button
          isLoading={pending}
          onClick={async () => {
            const done = await run(
              () => closeTrip(trip.id),
              "We couldn't close the trip. Try again.",
            );
            if (done) onDone();
          }}
        >
          Close trip & send
        </Button>
      </div>
    </div>
  );
};
