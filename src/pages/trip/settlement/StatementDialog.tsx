import { ReceiptText } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { firstName, formatNaira, plural } from "@/lib/format";
import {
  isClosed,
  openPaybacks,
  receiptStats,
  settlementPayers,
  statementFor,
} from "@/lib/settlement";
import { cn } from "@/lib/utils";
import type { Trip } from "@/types/trip";

interface StatementDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const MINUS = "−";

/** "+₦24,000" when they receive it, "−₦24,000" when they pay it. */
const signed = (amount: number) =>
  amount > 0
    ? `+${formatNaira(amount)}`
    : amount < 0
      ? `${MINUS}${formatNaira(-amount)}`
      : "—";

const headCell =
  "whitespace-nowrap px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-slate-500";
const cell = "whitespace-nowrap px-3 py-3 text-sm tabular-nums";

/** What each person sees on the statement they're sent. */
export const StatementDialog = ({
  trip,
  open,
  onOpenChange,
}: StatementDialogProps) => {
  const keep = trip.settlement.leftover === "keep";
  const payers = settlementPayers(trip);
  const paybacks = openPaybacks(trip);
  const receipts = receiptStats(trip);
  const name = (id: string) =>
    firstName(trip.members.find((m) => m.id === id)?.name ?? "Someone");

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      icon={<ReceiptText className="size-5" />}
      title={`${trip.name} · statement`}
      description={
        isClosed(trip)
          ? "Sent to everyone on the trip"
          : "What everyone will get when you close the trip"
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
                Evens out
              </th>
              <th scope="col" className={headCell}>
                {keep ? "Kept" : "Refund"}
              </th>
              <th scope="col" className={headCell}>
                Trip cost
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {payers.map((member) => {
              const line = statementFor(trip, member);
              return (
                <tr key={member.id}>
                  <td className="px-3 py-3 text-sm text-slate-900">
                    {member.isYou ? `${member.name} (you)` : member.name}
                  </td>
                  <td className={cn(cell, "text-slate-700")}>
                    {formatNaira(line.paidIn)}
                  </td>
                  <td
                    className={cn(
                      cell,
                      line.evensOut > 0
                        ? "text-green-700"
                        : line.evensOut < 0
                          ? "text-red-600"
                          : "text-slate-400",
                    )}
                  >
                    {signed(line.evensOut)}
                  </td>
                  <td className={cn(cell, "text-slate-700")}>
                    {line.leftover ? formatNaira(line.leftover) : "—"}
                  </td>
                  <td className={cn(cell, "font-semibold text-slate-900")}>
                    {formatNaira(line.tripCost)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Evens out: + is paid to them, {MINUS} is what they pay, so everyone ends
        up paying the same share.
        {keep ? " Kept money stays in the squad wallet as their credit." : ""}
      </p>

      {paybacks.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Split paybacks still open
          </h3>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm text-slate-700">
            {paybacks.map((p) => (
              <li key={`${p.split.id}-${p.fromId}`}>
                {name(p.fromId)} owes {name(p.toId)} {formatNaira(p.amount)} ·{" "}
                {p.split.title}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-5 flex items-center gap-2 border-t border-slate-200 pt-4 text-sm text-slate-600">
        <ReceiptText aria-hidden className="size-4 shrink-0 text-slate-400" />
        {receipts.withReceipt
          ? `${plural(receipts.withReceipt, "receipt")} attached`
          : "No receipts attached"}
      </p>
    </Dialog>
  );
};
