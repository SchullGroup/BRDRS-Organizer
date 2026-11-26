import { ReceiptText } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { firstName, formatMoney, formatSignedMoney } from "@/lib/format";
import { memberBalance, openPaybacks } from "@/lib/ledger";
import { isClosed } from "@/lib/settlement";
import { cn } from "@/lib/utils";
import type { Settlement, Trip } from "@/types/trip";

interface StatementDialogProps {
  trip: Trip;
  settlement: Settlement;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const headCell =
  "whitespace-nowrap px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-slate-500";
const cell = "whitespace-nowrap px-3 py-3 text-sm tabular-nums";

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
      icon={<ReceiptText className="size-5" />}
      title={`${trip.name} · statement`}
      description={
        closed
          ? "What everyone paid, and what's still open"
          : "What everyone has paid, still owes and gets back"
      }
      className="max-w-3xl"
    >
      <div className="relative mt-5 overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-140">
          <thead className="bg-slate-50">
            <tr className="border-b border-slate-200">
              <th scope="col" className={headCell}>
                Member
              </th>
              <th scope="col" className={headCell}>
                Paid in
              </th>
              <th scope="col" className={headCell}>
                Their share
              </th>
              <th scope="col" className={headCell}>
                Splits
              </th>
              {/* Who was refunded what isn't kept once the trip is closed. */}
              {!closed && (
                <th scope="col" className={headCell}>
                  Refund
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {people.map((member) => {
              const balance = memberBalance(trip, member);
              const splits = balance.owedToThem - balance.splitOwed;
              return (
                <tr key={member.id}>
                  <td className="px-3 py-3 text-sm text-slate-900">
                    {member.isYou ? `${member.name} (you)` : member.name}
                  </td>
                  <td className={cn(cell, "text-slate-700")}>
                    {money(balance.paidIn)}
                  </td>
                  <td className={cn(cell, "text-slate-700")}>
                    {money(balance.share)}
                  </td>
                  <td
                    className={cn(
                      cell,
                      splits > 0
                        ? "text-green-700"
                        : splits < 0
                          ? "text-red-600"
                          : "text-slate-400",
                    )}
                  >
                    {splits ? formatSignedMoney(splits, trip.currency) : "—"}
                  </td>
                  {!closed && (
                    <td className={cn(cell, "font-semibold text-slate-900")}>
                      {member.paid > 0 && settlement.leftover.perMember > 0
                        ? money(settlement.leftover.perMember)
                        : "—"}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Splits: + is owed to them, − is what they still owe.
      </p>

      {paybacks.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Split paybacks still open
          </h3>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm text-slate-700">
            {paybacks.map((p) => (
              <li key={`${p.split.id}-${p.fromId}`}>
                {name(p.fromId)} owes {name(p.toId)} {money(p.amount)} ·{" "}
                {p.split.title}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-5 flex items-center gap-2 border-t border-slate-200 pt-4 text-sm text-slate-600">
        <ReceiptText aria-hidden className="size-4 shrink-0 text-slate-400" />
        {total
          ? `${attached} of ${total} wallet payments have a receipt`
          : "Nothing was paid from the wallet"}
      </p>
    </Dialog>
  );
};
