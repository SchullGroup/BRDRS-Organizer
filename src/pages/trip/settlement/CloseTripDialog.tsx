import { CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { formatNaira, plural } from "@/lib/format";
import {
  evenLeftover,
  leftoverAmount,
  openPaybacks,
  settlementPositions,
  simplifyDebts,
} from "@/lib/settlement";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";

interface CloseTripDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Spells out everything closing does before it happens. */
export const CloseTripDialog = ({
  trip,
  open,
  onOpenChange,
}: CloseTripDialogProps) => {
  const { closeTrip } = useTrips();
  const going = trip.members.filter((m) => m.rsvp === "going").length;
  const transfers = simplifyDebts(settlementPositions(trip));
  const moved = transfers.reduce((sum, t) => sum + t.amount, 0);
  const leftover = leftoverAmount(trip);
  const each = evenLeftover(trip);
  const paybacks = openPaybacks(trip);

  const lines = [
    `${plural(going, "person", "people")} get a statement with every receipt`,
    transfers.length
      ? `${plural(transfers.length, "balance payment")} of ${formatNaira(moved)} ${
          trip.ledger.instantSettle
            ? "charged from BRDRS Wallet or Card"
            : "requested by bank transfer"
        }`
      : "Everyone paid in their share, so no balance payments",
    leftover > 0
      ? trip.settlement.leftover === "keep"
        ? `${formatNaira(leftover)} moves to a squad wallet for the next trip`
        : `${formatNaira(leftover)} refunded${each !== null ? ` · ${formatNaira(each)} each` : " by share"}`
      : null,
    trip.trustedContacts ? "Trusted-contact safety ends for this trip" : null,
  ].filter((line): line is string => !!line);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      icon={<CircleCheck className="size-5" />}
      title="Close the trip?"
      description="You can't reopen it afterwards."
    >
      <ul className="mt-5 flex flex-col gap-2.5">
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
      {paybacks.length > 0 && (
        <p className="mt-4 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          {plural(paybacks.length, "split payback")}{" "}
          {paybacks.length === 1 ? "is" : "are"} still open.{" "}
          {paybacks.length === 1
            ? "It stays on the statement and keeps nudging until paid."
            : "They stay on the statement and keep nudging until paid."}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            closeTrip(trip.id);
            onOpenChange(false);
          }}
        >
          Close trip & send
        </Button>
      </div>
    </Dialog>
  );
};
