import { Dialog } from "@/components/ui/Dialog";
import { firstName, formatMoney } from "@/components/format";
import { memberBalance, openPaybacks } from "@/lib/ledger";
import { isClosed, refundPreviewFor, refundedTo } from "@/lib/settlement";
import type { Settlement, Trip } from "@/types/trip";

interface StatementDialogProps {
  trip: Trip;
  settlement: Settlement;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Where everyone stands: what they paid, still owe and get back. */
export const StatementDialog = ({
  trip,
  settlement,
  open,
  onOpenChange,
}: StatementDialogProps) => {
  const closed = isClosed(trip);
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const people = trip.members.filter((m) => m.rsvp === "going" || m.paid > 0);
  const paybacks = openPaybacks(trip);
  const name = (id: string | undefined) =>
    firstName(trip.members.find((m) => m.id === id)?.name ?? "someone");
  const { attached, total } = settlement.receipts;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Statement"
      description={
        closed
          ? `What everyone paid for ${trip.name}, and what they got back.`
          : `What everyone has paid for ${trip.name}, what they owe and what they’ll get back.`
      }
      className="wide"
    >
      <div className="k-scroll relative -mx-6 mt-6 border-y border-(--line)">
        <table className="k-table stack">
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col" className="end">
                Paid in
              </th>
              <th scope="col" className="end">
                Splits
              </th>
              <th scope="col" className="end">
                {closed ? "Got back" : "Gets back"}
              </th>
            </tr>
          </thead>
          <tbody>
            {people.map((member) => {
              const balance = memberBalance(trip, member);
              const splits = balance.owedToThem - balance.splitOwed;
              const refund = closed
                ? refundedTo(settlement, member.id)
                : refundPreviewFor(settlement, member.id);
              return (
                <tr key={member.id}>
                  <td>
                    <b>
                      {member.name}
                      {member.isYou && " (you)"}
                    </b>
                  </td>
                  <td data-label="Paid in" className="end whitespace-nowrap">
                    <span>
                      <b>{money(balance.paidIn)}</b>
                      <small>of {money(balance.share)}</small>
                    </span>
                  </td>
                  <td data-label="Splits" className="end whitespace-nowrap">
                    <span
                      className={
                        splits > 0
                          ? "font-semibold text-(--good)"
                          : splits < 0
                            ? "font-semibold text-(--bad)"
                            : "text-(--soft)"
                      }
                    >
                      {splits > 0
                        ? `Is owed ${money(splits)}`
                        : splits < 0
                          ? `Owes ${money(-splits)}`
                          : "Square"}
                    </span>
                  </td>
                  <td
                    data-label={closed ? "Got back" : "Gets back"}
                    className="end whitespace-nowrap"
                  >
                    {refund > 0 ? (
                      <b>{money(refund)}</b>
                    ) : (
                      <span className="text-(--soft)">Nothing</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {paybacks.length > 0 && (
        <div className="mt-6">
          <h3 className="text-[18px] font-bold">Still to pay back</h3>
          <ul className="mt-2.5 grid gap-1.5 text-(--soft)">
            {paybacks.map((p) => (
              <li key={`${p.split.id}-${p.fromId}`}>
                {name(p.fromId)} owes {name(p.toId)} {money(p.amount)} for{" "}
                {p.split.title}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="o-hint mt-6">
        {total
          ? `${attached} of the ${total} wallet payments have a receipt.`
          : "Nothing was paid from the wallet."}
      </p>
    </Dialog>
  );
};
