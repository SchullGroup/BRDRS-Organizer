import { useState } from "react";
import { BarList, LineChart } from "@/kit/charts";
import { Btn, Card, Empty, Page, Pills, Stats, Table, Toggle } from "@/kit/kit";
import { LIVE } from "@/config/env";
import { toast } from "@/kit/toast";
import { downloadCsv } from "@/lib/csv";
import { eventPath } from "@/config/navigation";
import { many, money, moneyShort, num, pct, useShow, useTitle } from "../lib";
import { may } from "../live/may";
import { tap } from "../live/saving";
import { Head } from "../parts/bits";
import { useEv } from "../parts/useEv";
import { byCity, byDay, isOver, sold, totals } from "../stats";
import { NO_CITIES, whereKnown } from "./cities";
import type { Ev } from "../types";
import { setTell } from "./actions";

const SPANS = [
  { id: "7", name: "7 days" },
  { id: "30", name: "30 days" },
  { id: "90", name: "90 days" },
] as const;

export function Sales() {
  const e = useEv();
  useTitle(`Sales, ${e.name}`);
  const empty = useShow() === "empty";
  const [span, setSpan] = useState<(typeof SPANS)[number]["id"]>("30");
  const [what, setWhat] = useState<"money" | "tickets">("money");
  const paid = e.orders.filter(
    (o) => !o.free && (o.state === "paid" || o.state === "part"),
  );
  if (empty || (e.sums ? !e.sums.tickets && !e.sums.gross : !e.orders.length))
    return (
      <Page title="Sales">
        <Empty
          title="No sales yet"
          actions={
            e.status === "draft" ? (
              <Btn to={eventPath(e.id)}>Finish and publish</Btn>
            ) : (
              <Btn to={eventPath(e.id, "announcements?new=1")}>
                Tell people about it
              </Btn>
            )
          }
        >
          The first sale draws the first line. Most events start slowly and pick
          up in the last fortnight, so give it a moment.
        </Empty>
      </Page>
    );
  const t = totals(e);
  const now = byDay(e, Number(span));
  const twice = byDay(e, Number(span) * 2);
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
  const inSpan = sum(now[what]);
  const before = sum(twice[what].slice(0, Number(span)));
  const shift = before ? Math.round(((inSpan - before) / before) * 100) : null;
  const show = (n: number) =>
    what === "money" ? money(n, e.currency) : num(n);
  const cities = byCity(e).filter(whereKnown);
  const away = cities
    .filter((c) => c.name !== e.city)
    .reduce((n, c) => n + c.value, 0);
  const all = sum(cities.map((c) => c.value));
  const tell = (change: Partial<Ev["tell"]>, words: string) =>
    void tap(() => setTell(e, change), words);
  const inOrders = sum(paid.map((o) => o.total));
  const orders = e.sums?.orders ?? paid.length;
  /** What each ticket brought in, after refunds. */
  const tookBy = (tier: string) =>
    e.sums?.byTier
      ? sum(e.sums.byTier.filter((x) => x.tier === tier).map((x) => x.money))
      : sum(
          e.orders
            .filter(
              (o) =>
                o.tier === tier &&
                o.state !== "pending" &&
                o.state !== "failed",
            )
            .map((o) => o.total - o.refunded),
        );
  const promos = e.sums?.byPromo
    ? e.sums.byPromo.map((p) => ({
        name: p.code,
        value: p.orders,
        note: `gave ${money(p.off, e.currency)} off`,
      }))
    : e.promos
        .filter((p) => p.used)
        .map((p) => ({
          name: p.code,
          value: p.used,
          note: `took ${money(sum(paid.filter((o) => o.promo === p.code).map((o) => o.total)), e.currency)}`,
        }));
  const save = () => {
    downloadCsv(`${e.id}-sales.csv`, [
      ["Day", "Tickets", `Money (${e.currency})`],
      ...now.days.map((d, i) => [d, now.tickets[i], now.money[i]]),
    ]);
    toast("Sales exported");
  };
  return (
    <Page
      title="Sales"
      actions={
        <Btn kind="soft" onClick={save}>
          Export
        </Btn>
      }
    >
      <section className="ev-takings">
        <div className="top">
          <div>
            <p>
              <b>{show(inSpan)}</b>
            </p>
            <span>
              {what === "money" ? "taken" : "tickets sold"} in the last {span}{" "}
              days
              {shift !== null &&
                Math.abs(shift) < 1000 &&
                `, ${shift >= 0 ? `up ${shift}%` : `down ${-shift}%`} on the ${span} before`}
              {LIVE && what === "money" && ", after refunds"}
            </span>
          </div>
          <div className="k-bar">
            <Pills
              label="Show"
              value={what}
              onPick={setWhat}
              items={[
                { id: "money", name: "Money" },
                { id: "tickets", name: "Tickets" },
              ]}
            />
            <Pills label="Time" value={span} onPick={setSpan} items={SPANS} />
          </div>
        </div>
        <div className="ev-two">
          <div className="min-w-0">
            <LineChart
              label={`${what === "money" ? "Money taken" : "Tickets sold"} each day`}
              days={now.days}
              series={[
                {
                  name: what === "money" ? "Money" : "Tickets",
                  values: now[what],
                },
              ]}
              format={(n) =>
                what === "money" ? moneyShort(n, e.currency) : num(n)
              }
              height={280}
            />
          </div>
          <Card
            title="Where buyers come from"
            note={
              all ? `${pct(away, all)}% are travelling to ${e.city}` : undefined
            }
          >
            {all || !LIVE ? (
              <BarList
                label="Tickets by city"
                items={cities.slice(0, 7)}
                format={(n) => `${pct(n, all)}%`}
              />
            ) : (
              <p className="k-soft leading-relaxed">{NO_CITIES}</p>
            )}
          </Card>
        </div>
      </section>
      <Stats
        label="All time"
        items={[
          {
            label: "Kept so far",
            value: money(t.net, e.currency),
            note: "After refunds, before fees",
          },
          {
            label: "Tickets sold",
            value: num(t.tickets),
            note: `${pct(t.tickets, t.capacity)}% of ${num(t.capacity)}`,
          },
          {
            label: "Average order",
            value: money(
              Math.round((e.sums ? t.net : inOrders) / Math.max(1, orders)),
              e.currency,
            ),
            note: LIVE
              ? `After refunds, from ${many(orders, "paid order")}`
              : undefined,
          },
        ]}
      />
      <div className="ev-pairs">
        <div className="ev-gap">
          <Head title="By ticket" />
          <div className="k-card flush">
            <Table
              label="Sales by ticket"
              rows={e.tiers}
              keyOf={(x) => x.id}
              columns={[
                { head: "Ticket", cell: (x) => <b>{x.name}</b> },
                {
                  head: "Sold",
                  cell: (x) => `${num(sold(e, x))} of ${num(x.capacity)}`,
                  end: true,
                },
                {
                  head: "Money",
                  cell: (x) => money(tookBy(x.id), e.currency),
                  end: true,
                },
              ]}
            />
          </div>
        </div>
        {promos.length > 0 && (
          <div className="ev-gap">
            <Head title="By promo code" />
            <BarList
              label="Orders by promo code"
              items={promos}
              format={(n) => many(n, "order")}
            />
          </div>
        )}
      </div>
      {!isOver(e) && may(e, "page") && (
        <div className="grid max-w-2xl gap-3">
          <Head title="Tell me when" note="By push and email." />
          <Toggle
            title="A ticket sells"
            note="One message each time. Best for small events"
            on={e.tell.sale}
            onChange={(sale) =>
              tell(
                { sale },
                sale
                  ? "We’ll tell you about every sale"
                  : "No message for each sale",
              )
            }
          />
          <Toggle
            title="I’m halfway, or nearly there"
            note="At 50% and 90% of tickets sold"
            on={e.tell.milestone}
            onChange={(milestone) =>
              tell(
                { milestone },
                milestone
                  ? "We’ll tell you at 50% and 90%"
                  : "No milestone messages",
              )
            }
          />
          <Toggle
            title="A ticket sells out"
            on={e.tell.soldOut}
            onChange={(soldOut) =>
              tell(
                { soldOut },
                soldOut
                  ? "We’ll tell you when one sells out"
                  : "No sold out messages",
              )
            }
          />
        </div>
      )}
    </Page>
  );
}
