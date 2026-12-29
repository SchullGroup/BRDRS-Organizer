import { useState } from "react";
import { Check } from "lucide-react";
import { Btn, Lines, Notice, Sheet } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { many, money, toCents } from "../lib";
import { useEv } from "../parts/useEv";
import { guestName, tierName } from "../stats";
import { refund } from "../store";
import type { Order } from "../types";

/** Choose which tickets in an order to refund. `first` is ticked to begin with. */
export function RefundSheet({
  order,
  first,
  onClose,
}: {
  order: Order;
  first?: string;
  onClose: () => void;
}) {
  const e = useEv();
  const people = e.tiers.find((t) => t.id === order.tier)?.people ?? 1;
  // Fixed when the sheet opens: once refunded they leave the event's list, before this closes.
  const [tickets] = useState(() => {
    const live = e.guests.filter(
      (g) => g.order === order.ref && g.state === "valid",
    );
    return Array.from({ length: Math.ceil(live.length / people) }, (_, i) =>
      live.slice(i * people, (i + 1) * people),
    );
  });
  const [picked, setPicked] = useState<number[]>(() => {
    const at = tickets.findIndex((t) => t.some((g) => g.code === first));
    return at >= 0 ? [at] : tickets.map((_, i) => i);
  });
  const [busy, setBusy] = useState(false);
  const back = toCents((order.total / order.qty) * picked.length);
  const used = picked.some((i) =>
    tickets[i].some((g) => Object.keys(g.in).length),
  );
  const go = () => {
    setBusy(true);
    // TODO(backend): refund through the payment provider, then update the order.
    setTimeout(() => {
      refund(
        e.id,
        order.ref,
        picked.flatMap((i) => tickets[i].map((g) => g.code)),
      );
      toast(
        order.free
          ? `${many(picked.length, "ticket")} cancelled`
          : `${money(back, e.currency)} on its way back to ${order.buyer}`,
      );
      onClose();
    }, 500);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={order.free ? "Cancel free ticket" : `Refund ${order.buyer}`}
      actions={
        <>
          <Btn kind="danger" busy={busy} disabled={!picked.length} onClick={go}>
            {order.free
              ? `Cancel ${many(picked.length, "ticket")}`
              : `Refund ${money(back, e.currency)}`}
          </Btn>
          <Btn kind="soft" onClick={onClose}>
            Not now
          </Btn>
        </>
      }
    >
      <div className="ev-gap">
        <ul className="ev-picks" aria-label="Tickets in this order">
          {tickets.map((t, i) => {
            const on = picked.includes(i);
            return (
              <li key={t[0].code}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() =>
                    setPicked(
                      on ? picked.filter((x) => x !== i) : [...picked, i],
                    )
                  }
                >
                  <i>
                    <Check aria-hidden />
                  </i>
                  <span>
                    <b>
                      {people > 1 ? tierName(e, order.tier) : guestName(t[0])}
                    </b>
                    <small>
                      {people > 1
                        ? t
                            .map(guestName)
                            .filter((n) => n !== "No name yet")
                            .join(", ") || "No names yet"
                        : `${tierName(e, order.tier)}, ${t[0].code}`}
                    </small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {!order.free && (
          <Lines
            rows={[
              {
                label: `${many(picked.length, "ticket")} at ${money(order.total / order.qty, e.currency)}`,
                value: money(back, e.currency),
              },
            ]}
            total={{
              label: "Goes back to the buyer",
              value: money(back, e.currency),
            }}
          />
        )}
        {/* TODO(copy): BRDRS to confirm whether the service fee is returned with a refund. */}
        {used ? (
          <Notice tone="warn" title="Someone has already come in on this">
            You can still refund it. Their check-in stays on the record.
          </Notice>
        ) : (
          <p className="k-soft leading-relaxed">
            {order.free
              ? "The code stops working at the door and we email them to say so."
              : "It goes back the way they paid. The codes stop working straight away, the places go back on sale, and we email the buyer."}
          </p>
        )}
      </div>
    </Sheet>
  );
}
