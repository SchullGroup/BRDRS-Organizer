import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { formatMoney, plural } from "@/components/format";
import { Notice } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { openPaybacks } from "@/lib/ledger";
import { openDebts } from "@/lib/settlement";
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
    title="Close the trip?"
    description="You can’t open it again afterwards."
    className="slim"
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
  const debts = openDebts(settlement);
  const owed = debts.reduce((sum, debt) => sum + debt.amount, 0);
  const paybacks = openPaybacks(trip).length;
  const { amount: leftover, recipients } = settlement.leftover;
  const refunds = leftover > 0 && recipients > 0;

  const lines = [
    "Everyone with a BRDRS account hears that the trip is settled",
    refunds
      ? `${money(leftover)} goes back to ${plural(recipients, "person", "people")}, in line with what each of them paid in`
      : null,
    trip.trustedContacts
      ? "Trusted contacts end for everyone on the trip"
      : null,
  ].filter((line): line is string => !!line);

  return (
    <div className="mt-6 flex flex-col gap-6">
      <ul className="flex flex-col gap-3">
        {lines.map((line) => (
          <li key={line} className="flex gap-3">
            <Check
              aria-hidden
              className="mt-0.5 size-5 shrink-0 text-(--ink)"
            />
            {line}
          </li>
        ))}
      </ul>
      {debts.length > 0 && (
        <Notice tone="warn" title={`${money(owed)} is still owed`}>
          Closing the trip doesn’t collect it
          {paybacks ? ", but people can still pay splits back afterwards" : ""}.
        </Notice>
      )}
      <FormAlert message={error} />
      <div className="o-foot">
        <Button
          isLoading={pending}
          onClick={async () => {
            const done = await run(
              () => closeTrip(trip.id),
              "We couldn’t close the trip. Try again.",
            );
            if (!done) return;
            onDone();
            toast("The trip is closed");
          }}
        >
          Close the trip
        </Button>
        <Button variant="outline" disabled={pending} onClick={onDone}>
          Not yet
        </Button>
      </div>
    </div>
  );
};
