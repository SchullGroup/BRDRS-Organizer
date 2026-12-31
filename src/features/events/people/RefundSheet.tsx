import { useState } from "react";
import { Check } from "lucide-react";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { Btn, Lines, Notice, Sheet } from "@/kit/kit";
import { many, money, toCents } from "../lib";
import { useSaving } from "../live/saving";
import { useGet } from "../live/useGet";
import { useEv } from "../parts/useEv";
import { guestName, tierName } from "../stats";
import { refund } from "../store";
import type { Ev, Guest, Order } from "../types";
import { goesBackAt, itemName, type GoesBack } from "./actions";

const sizeOf = (e: Ev, tier: string) =>
  e.tiers.find((t) => t.id === tier)?.people ?? 1;
/** The tickets in an order that still work. A table for four is one ticket, refunded together. */
function ticketsIn(e: Ev, order: Order): Guest[][] {
  const all = e.guests.filter((g) => g.order === order.ref);
  return [...new Set(all.map((g) => g.tier))]
    .flatMap((tier) => {
      const own = all.filter((g) => g.tier === tier);
      const size = sizeOf(e, tier);
      return Array.from({ length: Math.ceil(own.length / size) }, (_, i) =>
        own.slice(i * size, (i + 1) * size),
      );
    })
    .filter((t) => t.some((g) => g.state === "valid"));
}

function Pick({
  on,
  title,
  note,
  onPick,
}: {
  on: boolean;
  title: string;
  note: string;
  onPick: () => void;
}) {
  return (
    <li>
      <button type="button" role="checkbox" aria-checked={on} onClick={onPick}>
        <i>
          <Check aria-hidden />
        </i>
        <span>
          <b>{title}</b>
          <small>{note}</small>
        </span>
      </button>
    </li>
  );
}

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
  const { busy, error, run } = useSaving();
  const now = ticketsIn(e, order);
  // Held still while it's sent: once refunded they leave the event's list, before this closes.
  const [sending, setSending] = useState<Guest[][] | null>(null);
  const tickets = sending ?? now;
  const merch = (order.items ?? []).filter(
    (i) => !e.tiers.some((t) => t.id === i.tier),
  );
  /** The first code of each ticket that's ticked. */
  const [ticked, setTicked] = useState<string[]>(() => {
    const one = now.find((t) => t.some((g) => g.code === first));
    return (one ? [one] : now).map((t) => t[0].code);
  });
  const picked = tickets.filter((t) => ticked.includes(t[0].code));
  /** Merch only goes back with everything else in the order. */
  const [whole, setWhole] = useState(!first && merch.length > 0);
  const codes = picked.flat().map((g) => g.code);
  const none = !picked.length && !whole;
  const real = LIVE && !order.free;
  const {
    got,
    error: noSum,
    again,
  } = useGet<GoesBack>(
    real && !none ? goesBackAt(e, order.ref, whole ? undefined : codes) : null,
    200,
  );
  const back = real
    ? got?.refunded
    : toCents((order.total / order.qty) * picked.length);
  const used = picked.flat().some((g) => Object.keys(g.in).length);
  const things = [
    ...(picked.length ? [many(picked.length, "ticket")] : []),
    ...(whole ? ["merch"] : []),
  ].join(" and ");
  const go = async () => {
    setSending(tickets);
    const done = await run(
      () =>
        refund(e.id, order.ref, codes, {
          whole,
          amount: real ? back : undefined,
        }),
      order.free
        ? `${many(picked.length, "ticket")} cancelled`
        : `${money(back ?? 0, e.currency)} on its way back to ${order.buyer}`,
    );
    if (done) return onClose();
    setSending(null);
    if (real) again();
  };
  const pick = (code: string, on: boolean) => {
    if (busy) return;
    setTicked(on ? [...ticked, code] : ticked.filter((x) => x !== code));
    if (!on) setWhole(false);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={order.free ? "Cancel free ticket" : `Refund ${order.buyer}`}
      actions={
        <>
          <Btn
            kind="danger"
            busy={busy}
            disabled={none || (real && back === undefined)}
            onClick={go}
          >
            {order.free
              ? `Cancel ${many(picked.length, "ticket")}`
              : `Refund ${back === undefined ? things : money(back, e.currency)}`}
          </Btn>
          <Btn kind="soft" onClick={onClose}>
            Not now
          </Btn>
        </>
      }
    >
      <div className="ev-gap">
        <ul className="ev-picks" aria-label="Tickets in this order">
          {tickets.map((t) => {
            const on = picked.includes(t);
            const tier = t[0].tier;
            const group = sizeOf(e, tier) > 1;
            return (
              <Pick
                key={t[0].code}
                on={on}
                onPick={() => pick(t[0].code, !on)}
                title={group ? tierName(e, tier) : guestName(t[0])}
                note={
                  group
                    ? t
                        .map(guestName)
                        .filter((n) => n !== "No name yet")
                        .join(", ") || "No names yet"
                    : `${tierName(e, tier)}, ${t[0].code}`
                }
              />
            );
          })}
          {merch.length > 0 && (
            <Pick
              on={whole}
              onPick={() => {
                if (busy) return;
                if (!whole) setTicked(tickets.map((t) => t[0].code));
                setWhole(!whole);
              }}
              title={merch.map(itemName).join(", ")}
              note={
                tickets.length
                  ? "Merch can only be refunded with the whole order"
                  : "Merch"
              }
            />
          )}
        </ul>
        {!order.free && !none && (
          <Lines
            rows={
              !real
                ? [
                    {
                      label: `${things} at ${money(order.total / order.qty, e.currency)}`,
                      value: money(back ?? 0, e.currency),
                    },
                  ]
                : got?.fee
                  ? [
                      {
                        label: "Service fee, which doesn’t go back",
                        value: money(got.fee, e.currency),
                      },
                    ]
                  : []
            }
            total={{
              label: "Goes back to the buyer",
              value:
                back !== undefined
                  ? money(back, e.currency)
                  : noSum
                    ? "Not known"
                    : "Working it out…",
            }}
          />
        )}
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
        <FormAlert message={error || (none ? "" : noSum)} />
      </div>
    </Sheet>
  );
}
