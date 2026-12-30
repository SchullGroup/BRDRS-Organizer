import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import {
  Btn,
  Confirm,
  Empty,
  Field,
  Notice,
  Page,
  Pills,
  Select,
  Sheet,
  Status,
  Table,
  Tabs,
  TextArea,
  Toggle,
  type Tone,
} from "@/kit/kit";
import { toast } from "@/kit/toast";
import { tooSoon } from "@/lib/tooSoon";
import { showMistake } from "@/lib/showMistake";
import {
  day,
  daysTo,
  isEmail,
  many,
  money,
  newId,
  num,
  pct,
  shortDay,
  sign,
  TODAY,
  useShow,
  useTitle,
} from "../lib";
import { Head, Meter } from "../parts/bits";
import { Off } from "../parts/Off";
import { useEv } from "../parts/useEv";
import { useTab } from "../parts/useTab";
import {
  firstOpen,
  held,
  isOver,
  left,
  offered,
  sold,
  tierName,
  tierState,
  type TierState,
} from "../stats";
import { edit, giveTickets } from "../store";
import type { Ev, Promo, Tier, Waiter } from "../types";
import { TierSheet } from "./TierSheet";

const TABS = ["tickets", "codes", "free", "waiting"] as const;
const STATE: Record<TierState, { tone: Tone; name: string }> = {
  onsale: { tone: "good", name: "On sale" },
  soldout: { tone: "info", name: "Sold out" },
  early: { tone: "plain", name: "Not open yet" },
  ended: { tone: "plain", name: "Ended" },
  paused: { tone: "warn", name: "Paused" },
};

function Stub({ tier, onOpen }: { tier: Tier; onOpen: () => void }) {
  const e = useEv();
  const state = tierState(e, tier);
  const n = sold(e, tier);
  const kept = held(e, tier);
  const out = offered(e, tier);
  const dates = tier.closes
    ? daysTo(tier.closes) < 0
      ? `Ended ${shortDay(tier.closes)}`
      : `Until ${shortDay(tier.closes)}`
    : tier.opens && daysTo(tier.opens) > 0
      ? `Opens ${shortDay(tier.opens)}`
      : null;
  return (
    <li className="ev-stub" data-state={state}>
      <button type="button" onClick={onOpen} aria-label={`Edit ${tier.name}`}>
        <span className="price">
          <b>{tier.price ? money(tier.price, e.currency) : "Free"}</b>
          {tier.people > 1 && <small>for {tier.people} people</small>}
        </span>
        <span className="what">
          <span className="top">
            <b>{tier.name}</b>
            <Status tone={STATE[state].tone}>{STATE[state].name}</Status>
          </span>
          <small>
            {tier.about || "No description yet"}
            {dates && `. ${dates}`}
          </small>
          <Meter
            value={n}
            held={kept + out}
            max={tier.capacity}
            label={`${pct(n, tier.capacity)}% sold`}
          />
          <span className="nums">
            <span>
              {num(n)} of {num(tier.capacity)} sold
            </span>
            <span>
              {kept ? `${num(kept)} held back, ` : ""}
              {out ? `${num(out)} offered, ` : ""}
              {num(left(e, tier))} left
            </span>
          </span>
        </span>
        <MoreHorizontal aria-hidden />
      </button>
    </li>
  );
}

function Codes({
  adding,
  close,
  add,
}: {
  adding: boolean;
  close: () => void;
  add: () => void;
}) {
  const e = useEv();
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<Promo["kind"]>("percent");
  const [off, setOff] = useState("10");
  const [tiers, setTiers] = useState<string[]>([]);
  const [limit, setLimit] = useState("");
  const [ends, setEnds] = useState("");
  const [tried, setTried] = useState(false);
  const clean = code.trim().toUpperCase().replace(/\s/g, "");
  const n = Number(off);
  const cheapest = Math.min(
    ...e.tiers
      .filter((t) => t.price && (!tiers.length || tiers.includes(t.id)))
      .map((t) => t.price),
  );
  const bad = {
    code: !clean
      ? "Type a code, for example POUI10"
      : e.promos.some((p) => p.code === clean)
        ? "You already have this code"
        : undefined,
    off: !n
      ? "How much off?"
      : kind === "percent" && n > 100
        ? "100% is the most you can take off"
        : kind === "amount" && n > cheapest
          ? `More than the cheapest ticket, ${money(cheapest, e.currency)}`
          : undefined,
    ends: ends && ends < TODAY ? "This day has gone" : undefined,
  };
  const save = () => {
    setTried(true);
    showMistake();
    if (bad.code || bad.off || bad.ends) return;
    edit(e.id, (x) => ({
      promos: [
        {
          code: clean,
          kind,
          off: n,
          tiers,
          limit: limit ? Number(limit) : null,
          used: 0,
          ends: ends || null,
          on: true,
        },
        ...x.promos,
      ],
    }));
    toast(`${clean} is live`);
    setCode("");
    setTried(false);
    close();
  };
  const flip = (p: Promo) => {
    edit(e.id, (x) => ({
      promos: x.promos.map((o) =>
        o.code === p.code ? { ...o, on: !o.on } : o,
      ),
    }));
    toast(p.on ? `${p.code} switched off` : `${p.code} switched on`);
  };
  return (
    <>
      <Head
        title="Promo codes"
        note="People type these at checkout. Share one in a post, or give a promoter their own to see what they bring in."
        action={
          <Btn small onClick={add}>
            New code
          </Btn>
        }
      />
      <div className="k-card flush">
        <Table
          label="Promo codes"
          rows={e.promos}
          keyOf={(p) => p.code}
          empty={
            <Empty
              title="No codes yet"
              actions={<Btn onClick={add}>New code</Btn>}
            >
              Start with one for people who came last time.
            </Empty>
          }
          columns={[
            {
              head: "Code",
              cell: (p) => <b className="tracking-wide">{p.code}</b>,
            },
            {
              head: "Takes off",
              cell: (p) =>
                p.kind === "percent" ? `${p.off}%` : money(p.off, e.currency),
            },
            {
              head: "Works on",
              cell: (p) =>
                p.tiers.length
                  ? p.tiers.map((t) => tierName(e, t)).join(", ")
                  : "Every ticket",
            },
            {
              head: "Used",
              cell: (p) =>
                `${num(p.used)}${p.limit ? ` of ${num(p.limit)}` : ""}`,
              end: true,
            },
            {
              head: "Ends",
              cell: (p) => (p.ends ? shortDay(p.ends) : "When you stop it"),
            },
            {
              head: "",
              cell: (p) =>
                p.ends && daysTo(p.ends) < 0 ? (
                  <Status>Ended</Status>
                ) : (
                  <Btn small kind="soft" onClick={() => flip(p)}>
                    {p.on ? "Switch off" : "Switch on"}
                  </Btn>
                ),
              end: true,
            },
          ]}
        />
      </div>
      <Sheet
        open={adding}
        onClose={close}
        title="New promo code"
        actions={<Btn onClick={save}>Create code</Btn>}
      >
        <div className="k-form ev-form gap-5!">
          <Field
            label="Code"
            value={code}
            onChange={(x) => setCode(x.target.value.toUpperCase())}
            error={tried ? bad.code : undefined}
            hint="Short and easy to say out loud"
            autoComplete="off"
          />
          <Pills
            label="Kind of discount"
            value={kind}
            onPick={setKind}
            items={[
              { id: "percent", name: "Percentage" },
              { id: "amount", name: `Amount in ${sign(e.currency)}` },
            ]}
          />
          <Field
            label={
              kind === "percent"
                ? "Percent off"
                : `${sign(e.currency)} off each ticket`
            }
            inputMode="decimal"
            value={off}
            onChange={(x) => setOff(x.target.value.replace(/[^\d.]/g, ""))}
            error={tried ? bad.off : undefined}
          />
          {e.tiers.length > 1 && (
            <div className="grid gap-3">
              <span className="k-legend">Works on</span>
              <Pills
                label="Works on"
                value={tiers.length ? tiers : ["all"]}
                onPick={(id) =>
                  setTiers((t) =>
                    id === "all"
                      ? []
                      : t.includes(id)
                        ? t.filter((x) => x !== id)
                        : [...t, id],
                  )
                }
                items={[
                  { id: "all", name: "Every ticket" },
                  ...e.tiers.map((t) => ({ id: t.id, name: t.name })),
                ]}
              />
            </div>
          )}
          <div className="k-two items-start">
            <Field
              label="How many uses"
              inputMode="numeric"
              value={limit}
              onChange={(x) => setLimit(x.target.value.replace(/\D/g, ""))}
              hint="Leave empty for no limit"
            />
            <Field
              label="Last day"
              type="date"
              min={TODAY}
              value={ends}
              error={tried ? bad.ends : undefined}
              onChange={(x) => setEnds(x.target.value)}
              hint="Leave empty to stop it yourself"
            />
          </div>
        </div>
      </Sheet>
    </>
  );
}

function HeldAndFree({
  adding,
  close,
  add,
}: {
  adding: boolean;
  close: () => void;
  add: () => void;
}) {
  const e = useEv();
  const free = e.orders.filter((o) => o.free && o.state === "paid");
  const [tier, setTier] = useState(firstOpen(e));
  const [who, setWho] = useState("");
  const [tried, setTried] = useState(false);
  const [holding, setHolding] = useState(false);
  const [count, setCount] = useState("10");
  const [label, setLabel] = useState("");
  const [holdTier, setHoldTier] = useState(firstOpen(e));
  const emails = who.split(/[\s,;]+/).filter(Boolean);
  const wrong = emails.filter((x) => !isEmail(x));
  const t = e.tiers.find((x) => x.id === tier);
  const room = t ? left(e, t) : 0;
  const badWho = !emails.length
    ? "Add at least one email"
    : wrong.length
      ? `Check ${wrong.join(", ")}`
      : emails.length > room
        ? `Only ${many(room, "ticket")} left. Raise the capacity or hold fewer back`
        : undefined;
  const send = () => {
    setTried(true);
    showMistake();
    if (badWho) return;
    giveTickets(
      e.id,
      tier,
      emails.map((email) => ({ name: null, email })),
    );
    toast(`${many(emails.length, "free ticket")} sent`);
    setWho("");
    setTried(false);
    close();
  };
  const ht = e.tiers.find((x) => x.id === holdTier);
  const badHold = !Number(count)
    ? "How many?"
    : ht && Number(count) > left(e, ht)
      ? `Only ${left(e, ht)} left to hold`
      : undefined;
  return (
    <>
      <Head
        title="Held back"
        note="Off sale until you release them. Good for press, sponsors and people you always forget."
        action={
          <Btn small kind="soft" onClick={() => setHolding(true)}>
            Hold some back
          </Btn>
        }
      />
      <div className="k-card flush">
        <Table
          label="Tickets held back"
          rows={e.holds}
          keyOf={(h) => h.id}
          empty={
            <p className="k-soft p-6">
              Nothing held back. Every ticket is on sale.
            </p>
          }
          columns={[
            { head: "For", cell: (h) => <b>{h.who}</b> },
            { head: "Ticket", cell: (h) => tierName(e, h.tier) },
            { head: "How many", cell: (h) => num(h.count), end: true },
            {
              head: "",
              cell: (h) => (
                <Btn
                  small
                  kind="soft"
                  onClick={() => {
                    edit(e.id, (x) => ({
                      holds: x.holds.filter((o) => o.id !== h.id),
                    }));
                    toast(`${many(h.count, "ticket")} back on sale`, {
                      label: "Undo",
                      run: () =>
                        edit(e.id, (x) => ({ holds: [...x.holds, h] })),
                    });
                  }}
                >
                  Release
                </Btn>
              ),
              end: true,
            },
          ]}
        />
      </div>
      <Head
        title="Guest list"
        note="Free tickets you’ve given out. They count towards capacity and scan like any other."
        action={
          <Btn small onClick={add}>
            Give a free ticket
          </Btn>
        }
      />
      <div className="k-card flush">
        <Table
          label="Guest list"
          rows={free.slice(0, 12)}
          keyOf={(o) => o.ref}
          empty={<p className="k-soft p-6">Nobody’s on it yet.</p>}
          columns={[
            {
              head: "Sent to",
              cell: (o) => (
                <>
                  <b>{o.buyer}</b>
                  {o.email !== o.buyer && <small>{o.email}</small>}
                </>
              ),
            },
            { head: "Ticket", cell: (o) => tierName(e, o.tier) },
            { head: "How many", cell: (o) => num(o.qty), end: true },
            { head: "Sent", cell: (o) => shortDay(o.at), end: true },
          ]}
        />
      </div>
      <Sheet
        open={adding}
        onClose={close}
        title="Give a free ticket"
        actions={
          <Btn onClick={send} disabled={!e.tiers.length}>
            {emails.length > 1
              ? `Send ${emails.length} tickets`
              : "Send ticket"}
          </Btn>
        }
      >
        {e.tiers.length ? (
          <div className="k-form ev-form gap-5!">
            <Select
              label="Ticket"
              value={tier}
              onChange={(x) => setTier(x.target.value)}
              hint={`${num(room)} left`}
            >
              {e.tiers.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
            <TextArea
              label="Email"
              value={who}
              onChange={(x) => setWho(x.target.value)}
              error={tried ? badWho : undefined}
              hint="One ticket each. Put more emails on new lines."
              placeholder="amara@example.com"
            />
          </div>
        ) : (
          <Notice title="Create a ticket first">
            You need at least one kind of ticket before you can give one away.
          </Notice>
        )}
      </Sheet>
      <Sheet
        open={holding}
        onClose={() => setHolding(false)}
        title="Hold tickets back"
        actions={
          <Btn
            disabled={!!badHold || !label.trim()}
            onClick={() => {
              edit(e.id, (x) => ({
                holds: [
                  ...x.holds,
                  {
                    id: newId(),
                    tier: holdTier,
                    count: Number(count),
                    who: label.trim(),
                  },
                ],
              }));
              toast(
                `${many(Number(count), "ticket")} held for ${label.trim()}`,
              );
              setLabel("");
              setHolding(false);
            }}
          >
            Hold back
          </Btn>
        }
      >
        <div className="k-form ev-form gap-5!">
          <Field
            label="Who are they for?"
            value={label}
            onChange={(x) => setLabel(x.target.value)}
            placeholder="Press"
          />
          <Select
            label="Ticket"
            value={holdTier}
            onChange={(x) => setHoldTier(x.target.value)}
          >
            {e.tiers.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
          <Field
            label="How many"
            inputMode="numeric"
            value={count}
            onChange={(x) => setCount(x.target.value.replace(/\D/g, ""))}
            error={badHold}
            hint={ht && `${num(left(e, ht))} left on sale`}
          />
        </div>
      </Sheet>
    </>
  );
}

const WAIT: Record<Waiter["state"], { tone: Tone; name: string }> = {
  waiting: { tone: "plain", name: "Waiting" },
  offered: { tone: "info", name: "Offered" },
  bought: { tone: "good", name: "Bought" },
};
function Waiting() {
  const e = useEv();
  const next = e.waiting.filter((w) => w.state === "waiting");
  /** Room for them: in what they asked for, or in another ticket that's still selling. */
  const room = (x: Ev, w: Waiter) => {
    const fits = (t: Tier) => left(x, t) >= w.count;
    const own = x.tiers.find((t) => t.id === w.tier);
    return own && fits(own) && tierState(x, own) !== "ended"
      ? own
      : x.tiers.find(
          (t) => t.people === 1 && tierState(x, t) === "onsale" && fits(t),
        );
  };
  const offer = (ids: string[]) => {
    // The button moves on to the next people, so a second press would reach further down the list.
    if (tooSoon()) return;
    let sent = 0;
    // One at a time, so an offer never promises a ticket the one before it took.
    for (const id of ids)
      edit(e.id, (x) => {
        const w = x.waiting.find((o) => o.id === id);
        const t = w && room(x, w);
        if (!w || !t) return {};
        sent++;
        return {
          waiting: x.waiting.map((o) =>
            o.id === id
              ? {
                  ...o,
                  state: "offered" as const,
                  offer: t.id === o.tier ? undefined : t.id,
                }
              : o,
          ),
        };
      });
    toast(
      sent ? `${many(sent, "offer")} sent` : "There’s nothing left to offer",
    );
  };
  const ready = next.filter((w) => room(e, w)).slice(0, 3);
  return (
    <>
      <Head
        title="Waiting list"
        note="When a ticket sells out, people can leave their email. Offers go out in the order they joined."
        action={
          ready.length > 0 && (
            <Btn small onClick={() => offer(ready.map((w) => w.id))}>
              Offer to the next {ready.length}
            </Btn>
          )
        }
      />
      <div className="max-w-xl">
        <Toggle
          title="Let people join when something sells out"
          on={e.waitOn}
          onChange={(waitOn) => {
            edit(e.id, { waitOn });
            toast(waitOn ? "Waiting list open" : "Waiting list closed");
          }}
        />
      </div>
      {next.length > 0 && !ready.length && (
        <Notice tone="warn" title="Nothing left to offer them">
          Release some you’ve held back, or raise how many tickets there are.
          Then you can offer them here.
        </Notice>
      )}
      <div className="k-card flush">
        <Table
          label="People waiting"
          rows={e.waiting}
          keyOf={(w) => w.id}
          empty={
            <Empty title="Nobody is waiting" mood="asleep">
              The list starts by itself when a ticket sells out.
            </Empty>
          }
          columns={[
            {
              head: "Name",
              cell: (w) => (
                <>
                  <b>{w.name}</b>
                  <small>{w.email}</small>
                </>
              ),
            },
            {
              head: "Wants",
              cell: (w) => `${w.count} × ${tierName(e, w.tier)}`,
            },
            { head: "Joined", cell: (w) => shortDay(w.joined) },
            {
              head: "Status",
              cell: (w) => (
                <Status tone={WAIT[w.state].tone}>
                  {WAIT[w.state].name}
                  {w.offer && ` ${tierName(e, w.offer)}`}
                </Status>
              ),
            },
            {
              head: "",
              cell: (w) => {
                if (w.state !== "waiting") return null;
                const t = room(e, w);
                return t ? (
                  <Btn small kind="soft" onClick={() => offer([w.id])}>
                    Offer {t.id === w.tier ? "tickets" : t.name}
                  </Btn>
                ) : (
                  <span className="k-soft">None left</span>
                );
              },
              end: true,
            },
          ]}
        />
      </div>
    </>
  );
}

export function Tickets() {
  const e = useEv();
  useTitle(`Tickets, ${e.name}`);
  const empty = useShow() === "empty";
  const { tab, pick, adding, add, close } = useTab(TABS);
  const [open, setOpen] = useState<string | null>(null);
  const [pausing, setPausing] = useState(false);
  const tiers = empty ? [] : e.tiers;
  const tier = tiers.find((t) => t.id === open) ?? null;
  const running = tiers.filter(
    (t) => !t.paused && ["onsale", "early"].includes(tierState(e, t)),
  );
  const pauseAll = (paused: boolean) => {
    edit(e.id, (x) => ({
      tiers: x.tiers.map((t) =>
        ["ended", "soldout"].includes(tierState(x, t)) ? t : { ...t, paused },
      ),
    }));
    toast(paused ? "All sales paused" : "Sales are open again");
    setPausing(false);
  };
  return (
    <Page
      title="Tickets"
      actions={
        tab === "tickets" &&
        !isOver(e) &&
        tiers.length > 0 && <Btn onClick={add}>New ticket</Btn>
      }
    >
      <Off e={e} />
      <Tabs
        label="Tickets"
        value={tab}
        onPick={pick}
        items={[
          { id: "tickets", name: "Tickets", count: tiers.length },
          { id: "codes", name: "Promo codes", count: e.promos.length },
          { id: "free", name: "Held and guest list" },
          {
            id: "waiting",
            name: "Waiting list",
            count: e.waiting.filter((w) => w.state === "waiting").length,
          },
        ]}
      />
      {tab === "tickets" &&
        (tiers.length ? (
          <>
            <ul className="ev-stubs">
              {tiers.map((t) => (
                <Stub key={t.id} tier={t} onOpen={() => setOpen(t.id)} />
              ))}
            </ul>
            {!isOver(e) &&
              (running.length ? (
                <Btn
                  kind="ghost"
                  className="justify-self-start"
                  onClick={() => setPausing(true)}
                >
                  Pause all sales
                </Btn>
              ) : (
                tiers.some((t) => t.paused) && (
                  <Btn
                    className="justify-self-start"
                    onClick={() => pauseAll(false)}
                  >
                    Open sales again
                  </Btn>
                )
              ))}
          </>
        ) : (
          <Empty
            title="No tickets yet"
            actions={<Btn onClick={add}>Create a ticket</Btn>}
          >
            Start with one: a name, a price and how many. Add early birds and
            groups after.
          </Empty>
        ))}
      {tab === "codes" && <Codes adding={adding} add={add} close={close} />}
      {tab === "free" && (
        <HeldAndFree adding={adding} add={add} close={close} />
      )}
      {tab === "waiting" && <Waiting />}
      {tab === "tickets" && (tier || adding) && (
        <TierSheet
          key={tier?.id ?? "new"}
          tier={tier}
          onClose={() => {
            setOpen(null);
            if (adding) close();
          }}
        />
      )}
      <Confirm
        open={pausing}
        onClose={() => setPausing(false)}
        title="Pause all sales?"
        action="Pause sales"
        onConfirm={() => pauseAll(true)}
      >
        Your page stays up, but nobody can buy until you open sales again.
        Tickets already sold still work. The last day to change your mind is{" "}
        {e.start ? day(e.start) : "the event day"}.
      </Confirm>
    </Page>
  );
}
