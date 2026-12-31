import { useSearchParams } from "react-router-dom";
import { useState } from "react";
import { LIVE } from "@/config/env";
import { errorMessage } from "@/services/api/client";
import {
  Btn,
  Card,
  Notice,
  Page,
  RowLink,
  Stats,
  Status,
  Table,
  Tabs,
  Toggle,
  type Tone,
} from "@/kit/kit";
import { Mascot } from "@/kit/Mascot";
import { toast } from "@/kit/toast";
import { MoneyOff, TripGate, type TripProps } from "./Gate";
import {
  day,
  daysTo,
  first,
  going,
  lateBy,
  money,
  names,
  owed,
  standing,
  sum,
  toCome,
  waiting,
  type Standing,
} from "./lib";
import { Gaps } from "./Gaps";
import { RefundList } from "./RefundList";
import { PersonSheet } from "./PersonSheet";
import { RemindSheet } from "./Remind";
import { Strip } from "./Strip";
import type { Person } from "./types";

export const Collect = () => (
  <TripGate>{(p) => <CollectPage key={p.at} {...p} />}</TripGate>
);

const LOOK: Record<Standing, [Tone, string]> = {
  paid: ["good", "Paid"],
  waiting: ["info", LIVE ? "Bank transfer started" : "On its way"],
  returned: ["bad", "Bank sent it back"],
  late: ["bad", "Late"],
  track: ["plain", "On track"],
  none: ["plain", "Not started"],
  out: ["warn", "Dropped out"],
};
const TABS = ["all", "late", "bank", "plans"] as const;
type Tab = (typeof TABS)[number];

function CollectPage({ trip, path, co, blind, does }: TripProps) {
  const [q, setQ] = useSearchParams(),
    tab = TABS.find((t) => t === q.get("tab")) ?? "all",
    [open, setOpen] = useState<string | null>(q.get("person")),
    [who, setWho] = useState<string[] | null>(null);
  const c = trip.currency,
    all = going(trip),
    boss = trip.people.find((p) => p.role === "organiser"),
    target = sum(all, (p) => p.share),
    paid = sum(all, (p) => p.paid),
    way = sum(all, waiting),
    late = all.filter((p) => lateBy(p) > 0),
    lateSum = sum(late, lateBy);
  const bank = all.filter((p) => p.bank),
    plans = all.filter((p) => p.onPlan),
    out = trip.people.filter((p) => p.out && p.paid && !p.refund),
    unsent = (trip.refunds ?? []).filter(
      (r) => r.state !== "sent" && r.state !== "coming",
    ),
    done = target > 0 && paid >= target,
    next = all
      .flatMap(toCome)
      .filter((d) => daysTo(d.on) >= 0)
      .map((d) => d.on)
      .sort()[0];
  const pick = (t: Tab) =>
    setQ(
      (p) => {
        const x = new URLSearchParams(p);
        x.set("tab", t);
        return x;
      },
      { replace: true },
    );
  const rows = tab === "late" ? late : tab === "plans" ? plans : all,
    chase = late.filter((p) => !p.you).map((p) => p.id);
  if (blind)
    return (
      <Page title="Collect money" back={{ to: path(), label: trip.name }}>
        <MoneyOff boss={boss?.name} to={path("messages")} />
      </Page>
    );
  if (trip.status === "cancelled" || trip.status === "finished")
    return (
      <Page title="Collect money" back={{ to: path(), label: trip.name }}>
        <Notice
          tone="plain"
          title={
            trip.status === "cancelled"
              ? "This trip is cancelled"
              : "This trip is over"
          }
          actions={
            <Btn
              small
              to={path(trip.status === "cancelled" ? "cancel" : "finished")}
            >
              {trip.status === "cancelled"
                ? "See the refunds"
                : "See the final accounts"}
            </Btn>
          }
        >
          There’s nothing left to collect.
        </Notice>
      </Page>
    );
  return (
    <Page
      title="Collect money"
      back={{ to: path(), label: trip.name }}
      actions={
        chase.length ? (
          <Btn onClick={() => setWho(chase)}>
            Remind{" "}
            {chase.length === 1 ? first(late[0]) : `${chase.length} people`}
          </Btn>
        ) : undefined
      }
    >
      {done && (
        <div className="groups-cheer">
          <Mascot mood="happy" size={120} />
          <div>
            <h2>Everyone’s paid</h2>
            <p>
              {trip.cash
                ? `All ${money(target, c)} is in. ${money(trip.cash, c)} of it was paid by hand and isn’t in the group wallet yet.`
                : `All ${money(target, c)} is in the group wallet, ready to pay for the trip.`}
            </p>
          </div>
          <Btn to={path("wallet")}>Open the group wallet</Btn>
        </div>
      )}
      {trip.noDates && (
        <Notice
          title="People don’t know when to pay yet"
          actions={
            <Btn small to={path("wallet")}>
              Set the payment dates
            </Btn>
          }
        >
          {target
            ? "Set up the group wallet with a deposit and a last date, and we’ll remind everyone for you."
            : "Say how much each person pays and by when, and it all shows up here."}
        </Notice>
      )}
      {unsent.length > 0 && (
        <Card flush title="Refunds still to go">
          <RefundList {...{ trip, does, co }} refunds={unsent} />
        </Card>
      )}
      <Gaps {...{ trip, does }} />
      {out.map((p) => (
        <Notice
          key={p.id}
          tone="warn"
          title={`${first(p)} can’t make it, and has paid ${money(p.paid, c)}`}
          actions={
            // Only the main organiser can send money back.
            !co && (
              <Btn small to={path(`refund/${p.id}`)}>
                Sort out the refund
              </Btn>
            )
          }
        >
          {p.out?.said ? `“${p.out.said}”` : "They told us they can’t come."}
          {co && boss && ` ${boss.name} can sort out the refund.`}
        </Notice>
      ))}
      <Card>
        <p className="groups-total">
          <b>{money(paid, c)}</b>
          <span>
            in, out of {money(target, c)}
            {!done && next && `. Next payments are due ${day(next)}`}
          </span>
        </p>
        <Strip trip={trip} people={all} onOpen={setOpen} />
      </Card>
      {!done && (
        <Stats
          label="Payments"
          items={[
            {
              label: LIVE ? "By bank transfer" : "On its way",
              value: money(way, c),
              note: !way
                ? "Nothing waiting"
                : LIVE
                  ? "Started, not in yet"
                  : "From people’s banks",
            },
            {
              label: "Late",
              value: money(lateSum, c),
              note: late.length ? names(late.map(first)) : "Nobody is late",
              tone: late.length ? "bad" : "good",
            },
            {
              label: "Still to come",
              value: money(
                Math.max(0, target - paid - (LIVE ? 0 : way) - lateSum),
                c,
              ),
              note: next ? `From ${day(next)}` : undefined,
            },
          ]}
        />
      )}

      <div className="grid gap-4">
        <Tabs<Tab>
          label="Payments"
          value={tab}
          onPick={pick}
          items={[
            { id: "all", name: "Everyone", count: all.length },
            { id: "late", name: "Late", count: late.length },
            { id: "bank", name: "Bank payments", count: bank.length },
            { id: "plans", name: "Payment plans", count: plans.length },
          ]}
        />
        {tab === "bank" ? (
          <Bank {...{ trip, bank }} onRemind={(id) => setWho([id])} />
        ) : (
          <Card flush>
            <Table<Person>
              label="Who has paid"
              rows={rows}
              keyOf={(p) => p.id}
              onOpen={(p) => setOpen(p.id)}
              empty={
                <div className="px-6 py-10 text-center">
                  <p className="text-lg font-bold">
                    {tab === "late"
                      ? "Nobody is late"
                      : "Everyone’s paying the usual way"}
                  </p>
                  <p className="k-soft mt-1">
                    {tab === "late"
                      ? "If a payment is missed it shows up here."
                      : "Open anyone’s name to spread their payments out."}
                  </p>
                </div>
              }
              columns={[
                {
                  head: "Name",
                  cell: (p) => (
                    <b>
                      {p.you ? "You" : p.name}
                      {p.onPlan && <small>Pays in {p.dues.length} parts</small>}
                    </b>
                  ),
                },
                {
                  head: "Status",
                  cell: (p) => {
                    const [tone, text]: [Tone, string] = p.share
                      ? LOOK[standing(p)]
                      : ["plain", "Not paying"];
                    return <Status tone={tone}>{text}</Status>;
                  },
                },
                {
                  head: "Paid",
                  end: true,
                  cell: (p) => (
                    <>
                      {money(p.paid, c)}
                      <small>of {money(p.share, c)}</small>
                    </>
                  ),
                },
                {
                  head: "Next payment",
                  end: true,
                  cell: (p) => {
                    const d = toCome(p)[0];
                    return d ? (
                      <>
                        {money(d.amount, c)}
                        <small
                          className={
                            daysTo(d.on) < 0 ? "!text-(--bad)" : undefined
                          }
                        >
                          {daysTo(d.on) < 0
                            ? `Was due ${day(d.on)}`
                            : day(d.on)}
                        </small>
                      </>
                    ) : (
                      <span className="k-soft">
                        {waiting(p) ? "Waiting for the bank" : "Nothing left"}
                      </span>
                    );
                  },
                },
                {
                  head: "Remind",
                  end: true,
                  cell: (p) =>
                    owed(p) > 0 && !p.you ? (
                      <Btn small kind="soft" onClick={() => setWho([p.id])}>
                        {p.reminded && daysTo(p.reminded) === 0
                          ? "Reminded"
                          : "Remind"}
                      </Btn>
                    ) : null,
                },
              ]}
            />
          </Card>
        )}
      </div>

      {!trip.noDates && (
        <Card title="When we remind people for you">
          <Toggle
            title="Remind anyone with a payment coming up"
            note={
              LIVE
                ? "Three days before it’s due, on the day, then every three days until they pay."
                : "Three days before it’s due, on the day, and three days after. We stop as soon as they pay."
            }
            on={trip.autoRemind}
            onChange={(on) => {
              does.autoRemind(on).then(
                () =>
                  toast(
                    on
                      ? "Automatic reminders are on"
                      : "Automatic reminders are off",
                  ),
                (error: unknown) =>
                  toast(
                    errorMessage(error, "We couldn’t change that. Try again."),
                  ),
              );
            }}
          />
        </Card>
      )}
      <PersonSheet
        {...{ trip, does }}
        id={open}
        onClose={() => setOpen(null)}
        onRemind={(id) => setWho([id])}
        refundTo={co ? undefined : (id) => path(`refund/${id}`)}
      />
      <RemindSheet {...{ trip, does, who }} onClose={() => setWho(null)} />
    </Page>
  );
}

/** Bank payments take days, and sometimes come back. */
function Bank({
  trip,
  bank,
  onRemind,
}: {
  trip: TripProps["trip"];
  bank: Person[];
  onRemind: (id: string) => void;
}) {
  const c = trip.currency;
  if (!bank.length)
    return (
      <Card>
        <p className="text-lg font-bold">No bank payments waiting</p>
        <p className="k-soft mt-1">
          When someone pays from their bank account, you can follow it here
          until it lands.
        </p>
      </Card>
    );
  return (
    <Card
      title="From people’s banks"
      note={
        LIVE
          ? "They chose to pay by bank transfer. It counts once it lands."
          : "These usually take about 4 working days. We hold their place while we wait."
      }
    >
      {bank.map(
        (p) =>
          p.bank && (
            <RowLink
              key={p.id}
              title={`${money(p.bank.amount, c)} from ${p.name}`}
              note={
                p.bank.state === "waiting"
                  ? `${LIVE ? "Started" : "Sent"} ${day(p.bank.sent)}`
                  : `Sent ${day(p.bank.sent)}, then returned.${p.bank.why ? ` ${p.bank.why}.` : ""}`
              }
              end={
                p.bank.state === "waiting" ? (
                  <Status tone="info">{LOOK.waiting[1]}</Status>
                ) : (
                  <span className="flex flex-wrap items-center justify-end gap-2">
                    <Status tone="bad">Sent back</Status>
                    <Btn small kind="soft" onClick={() => onRemind(p.id)}>
                      Ask again
                    </Btn>
                  </span>
                )
              }
            />
          ),
      )}
    </Card>
  );
}
