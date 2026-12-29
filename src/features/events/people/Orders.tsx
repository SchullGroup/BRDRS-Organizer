import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Btn,
  Empty,
  Lines,
  Notice,
  Page,
  Pills,
  SearchBox,
  Sheet,
  Stats,
  Status,
  Table,
  TextArea,
  Timeline,
  type Tone,
} from "@/kit/kit";
import { toast } from "@/kit/toast";
import { downloadCsv } from "@/lib/csv";
import { eventPath } from "@/config/navigation";
import { clock, many, money, num, shortDay, useTitle } from "../lib";
import { useEv } from "../parts/useEv";
import { guestName, tierName, totals } from "../stats";
import { declineRefund } from "../store";
import type { Order } from "../types";
import { RefundSheet } from "./RefundSheet";

const FILTERS = [
  { id: "all", name: "All orders" },
  { id: "asked", name: "Asked for a refund" },
  { id: "refunded", name: "Refunded" },
  { id: "unpaid", name: "Not paid" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];
const fits: Record<Filter, (o: Order) => boolean> = {
  all: () => true,
  asked: (o) => !!o.asked,
  refunded: (o) => o.state === "refunded" || o.state === "part",
  unpaid: (o) => o.state === "pending" || o.state === "failed",
};
const STATE: Record<Order["state"], { tone: Tone; name: string }> = {
  paid: { tone: "good", name: "Paid" },
  part: { tone: "info", name: "Part refunded" },
  refunded: { tone: "plain", name: "Refunded" },
  pending: { tone: "warn", name: "Waiting for payment" },
  failed: { tone: "bad", name: "Payment failed" },
};
const OrderStatus = ({ o }: { o: Order }) =>
  o.asked ? (
    <Status tone="warn">Wants a refund</Status>
  ) : o.free && o.state === "paid" ? (
    <Status>Free</Status>
  ) : (
    <Status tone={STATE[o.state].tone}>{STATE[o.state].name}</Status>
  );
const time = (o: Order) => `${shortDay(o.at)}, ${clock(o.at.slice(11, 16))}`;

function OrderSheet({
  order: o,
  onClose,
}: {
  order: Order;
  onClose: () => void;
}) {
  const e = useEv();
  const [doing, setDoing] = useState<"look" | "refund" | "decline">("look");
  const [why, setWhy] = useState("");
  const guests = e.guests.filter((g) => g.order === o.ref);
  const paid = o.state === "paid" || o.state === "part";
  const discount = o.promo ? e.promos.find((p) => p.code === o.promo) : null;
  if (doing === "refund") return <RefundSheet order={o} onClose={onClose} />;
  if (doing === "decline")
    return (
      <Sheet
        open
        onClose={onClose}
        side
        title="Decline the refund"
        actions={
          <>
            <Btn
              disabled={why.trim().length < 5}
              onClick={() => {
                declineRefund(e.id, o.ref);
                toast(`${o.buyer} has been told`);
                onClose();
              }}
            >
              Decline and send
            </Btn>
            <Btn kind="soft" onClick={() => setDoing("look")}>
              Back
            </Btn>
          </>
        }
      >
        <TextArea
          label={`Tell ${o.buyer.split(" ")[0]} why`}
          rows={5}
          value={why}
          onChange={(x) => setWhy(x.target.value)}
          hint="We email this to them word for word. Their tickets keep working."
          placeholder="Refunds closed last week, but you can move your ticket to a friend."
        />
      </Sheet>
    );
  return (
    <Sheet
      open
      onClose={onClose}
      side
      title={`Order ${o.ref}`}
      actions={
        o.asked ? (
          <>
            <Btn onClick={() => setDoing("refund")}>Refund</Btn>
            <Btn kind="soft" onClick={() => setDoing("decline")}>
              Decline
            </Btn>
          </>
        ) : paid ? (
          <>
            <Btn
              onClick={() => {
                toast(`Order sent again to ${o.email}`);
                onClose();
              }}
            >
              Send again
            </Btn>
            <Btn kind="ghost" onClick={() => setDoing("refund")}>
              {o.free ? "Cancel ticket" : "Refund"}
            </Btn>
          </>
        ) : o.state === "refunded" ? undefined : (
          <Btn
            onClick={() => {
              toast(`Payment link sent to ${o.email}`);
              onClose();
            }}
          >
            Send a payment link
          </Btn>
        )
      }
    >
      <div className="ev-gap">
        {o.asked && (
          <Notice
            tone="warn"
            title={`${o.buyer.split(" ")[0]} asked for a refund`}
          >
            “{o.asked}”
          </Notice>
        )}
        {o.state === "pending" && (
          <Notice tone="warn" title="The money isn’t in yet">
            Their tickets are held until it arrives. Codes go out once it does.
          </Notice>
        )}
        {o.state === "failed" && (
          <Notice tone="bad" title="The payment didn’t go through">
            No money was taken and no tickets were sent.
          </Notice>
        )}
        <Lines
          rows={[
            { label: "Buyer", value: o.buyer },
            { label: "Email", value: o.email },
            { label: "From", value: o.from },
            { label: "Ordered", value: time(o) },
            {
              label: `${o.qty} × ${tierName(e, o.tier)}`,
              value: o.free ? "Free" : money(o.total, e.currency),
            },
            ...(o.promo
              ? [
                  {
                    label: "Code used",
                    value: `${o.promo}${discount ? `, ${discount.kind === "percent" ? `${discount.off}%` : money(discount.off, e.currency)} off` : ""}`,
                  },
                ]
              : []),
            ...(o.refunded
              ? [{ label: "Refunded", value: money(-o.refunded, e.currency) }]
              : []),
          ]}
          total={
            o.free
              ? undefined
              : {
                  label: paid || o.state === "refunded" ? "Kept" : "To pay",
                  value: money(o.total - o.refunded, e.currency),
                }
          }
        />
        {guests.length > 0 && (
          <div>
            <h3 className="mb-2 font-bold">Tickets</h3>
            <ul className="ev-codes">
              {guests.map((g) => (
                <li
                  key={g.code}
                  data-off={g.state === "refunded" ? "" : undefined}
                >
                  <b>{guestName(g)}</b>
                  <span>{g.code}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {o.state === "refunded" && !o.free && (
          <Timeline
            items={[
              { title: "Paid", note: time(o), state: "done" },
              {
                title: "Refunded",
                note: "Sent back the way they paid",
                state: "done",
              },
            ]}
          />
        )}
      </div>
    </Sheet>
  );
}

export function Orders() {
  const e = useEv();
  useTitle(`Orders, ${e.name}`);
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") as Filter | null;
  const filter: Filter = tab && tab in fits ? tab : "all";
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(25);
  const orders = params.get("show") === "empty" ? [] : e.orders;
  const order = orders.find((o) => o.ref === params.get("order"));
  const at = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(change)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  if (!orders.length)
    return (
      <Page title="Orders">
        <Empty
          title="No orders yet"
          actions={<Btn to={eventPath(e.id, "tickets")}>See your tickets</Btn>}
        >
          Each time someone buys, the order lands here with what they paid and
          who’s coming.
        </Empty>
      </Page>
    );
  const words = q.toLowerCase().trim();
  const rows = orders.filter(
    (o) =>
      fits[filter](o) &&
      (!words ||
        `${o.ref} ${o.buyer} ${o.email} ${o.promo ?? ""}`
          .toLowerCase()
          .includes(words)),
  );
  const t = totals(e);
  const asked = orders.filter(fits.asked);
  const save = () => {
    downloadCsv(`${e.id}-orders.csv`, [
      [
        "Order",
        "Buyer",
        "Email",
        "Ticket",
        "Quantity",
        `Total (${e.currency})`,
        `Refunded (${e.currency})`,
        "Code",
        "Status",
        "Ordered",
      ],
      ...rows.map((o) => [
        o.ref,
        o.buyer,
        o.email,
        tierName(e, o.tier),
        o.qty,
        o.total,
        o.refunded,
        o.promo ?? "",
        STATE[o.state].name,
        o.at.replace("T", " "),
      ]),
    ]);
    toast(`${many(rows.length, "order")} exported`);
  };
  return (
    <Page
      title="Orders"
      actions={
        <Btn kind="soft" onClick={save} disabled={!rows.length}>
          Export
        </Btn>
      }
    >
      <Stats
        label="Order totals"
        items={[
          { label: "Paid", value: money(t.gross, e.currency) },
          { label: "Refunded", value: money(t.refunded, e.currency) },
          {
            label: "Kept",
            value: money(t.net, e.currency),
            note: "Before fees",
          },
        ]}
      />
      {asked.length > 0 && filter !== "asked" && (
        <Notice
          tone="warn"
          title={`${many(asked.length, "buyer")} ${asked.length === 1 ? "is" : "are"} waiting to hear about a refund`}
          actions={
            <Btn small kind="white" onClick={() => at({ tab: "asked" })}>
              Answer them
            </Btn>
          }
        />
      )}
      <div className="grid gap-3.5">
        <div className="k-bar">
          <SearchBox
            label="Order, name, email or promo code"
            value={q}
            onChange={(v) => {
              setQ(v);
              setShown(25);
            }}
          />
        </div>
        <Pills
          label="Show"
          value={filter}
          onPick={(id) => {
            at({ tab: id === "all" ? null : id });
            setShown(25);
          }}
          items={FILTERS}
        />
      </div>
      <div className="k-card flush">
        <Table
          label="Orders"
          rows={rows.slice(0, shown)}
          keyOf={(o) => o.ref}
          onOpen={(o) => at({ order: o.ref })}
          empty={
            filter === "asked" && !words ? (
              <Empty title="All answered" mood="happy">
                Nobody is waiting for a refund.
              </Empty>
            ) : (
              <Empty title="No orders match">
                Try part of a name, an email or the order number.
              </Empty>
            )
          }
          columns={[
            {
              head: "Buyer",
              cell: (o) => (
                <>
                  <b>{o.buyer}</b>
                  <small>{o.ref}</small>
                </>
              ),
            },
            {
              head: "Tickets",
              cell: (o) => `${o.qty} × ${tierName(e, o.tier)}`,
            },
            { head: "Ordered", cell: time },
            { head: "Status", cell: (o) => <OrderStatus o={o} /> },
            {
              head: "Total",
              cell: (o) =>
                o.free ? "Free" : <b>{money(o.total, e.currency)}</b>,
              end: true,
            },
          ]}
        />
        {rows.length > shown && (
          <div className="k-more">
            <span>
              {num(shown)} of {num(rows.length)}
            </span>
            <Btn small kind="soft" onClick={() => setShown(shown + 50)}>
              Show more
            </Btn>
          </div>
        )}
      </div>
      {order && (
        <OrderSheet
          key={order.ref}
          order={order}
          onClose={() => at({ order: null })}
        />
      )}
    </Page>
  );
}
