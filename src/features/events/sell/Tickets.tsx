import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import {
  Btn,
  Confirm,
  Empty,
  Field,
  Notice,
  Page,
  Select,
  Sheet,
  Status,
  Table,
  Tabs,
  TextArea,
  Toggle,
  type Tone,
} from "@/kit/kit";
import { KitLink } from "@/kit/link";
import { eventPath } from "@/config/navigation";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { toast } from "@/kit/toast";
import { tooSoon } from "@/lib/tooSoon";
import { showMistake } from "@/lib/showMistake";
import {
  day,
  clock,
  daysTo,
  many,
  money,
  num,
  pct,
  shortDay,
  useShow,
  useTitle,
} from "../lib";
import { may } from "../live/may";
import { tap, useSaving } from "../live/saving";
import { Head, Meter } from "../parts/bits";
import { Off } from "../parts/Off";
import { SortList } from "../parts/SortList";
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
import { isAddress } from "../people/parse";
import { findEvent, giveTickets } from "../store";
import type { Ev, Tier, Waiter } from "../types";
import { AccessCodes } from "./AccessCodes";
import {
  holdBack,
  openWaiting,
  orderTickets,
  pauseAll,
  release,
  offerTo,
  takeBackOffer,
} from "./actions";
import { AtCheckout } from "./AtCheckout";
import { Codes } from "./Codes";
import { TierSheet } from "./TierSheet";

const TABS = ["tickets", "codes", "free", "waiting", "checkout"] as const;
/** Which tabs this person gets. Questions at checkout are only on real events. */
const shown = (e: Ev, tab: (typeof TABS)[number]) =>
  ({
    tickets: true,
    codes: may(e, "promos"),
    free: may(e, "people"),
    waiting: may(e, "people"),
    checkout: LIVE && may(e, "run"),
  })[tab];
const STATE: Record<TierState, { tone: Tone; name: string }> = {
  onsale: { tone: "good", name: "On sale" },
  soldout: { tone: "info", name: "Sold out" },
  early: { tone: "plain", name: "Not open yet" },
  ended: { tone: "plain", name: "Ended" },
  paused: { tone: "warn", name: "Paused" },
};

/** Without `onOpen` it's only there to read. */
function Stub({ tier, onOpen }: { tier: Tier; onOpen?: () => void }) {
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
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        className={onOpen ? undefined : "pointer-events-none"}
        aria-label={onOpen && `Edit ${tier.name}`}
      >
        <span className="price">
          <b>{tier.price ? money(tier.price, e.currency) : "Free"}</b>
          {tier.people > 1 && <small>for {tier.people} people</small>}
        </span>
        <span className="what">
          <span className="top">
            <b>{tier.name}</b>
            <Status tone={STATE[state].tone}>{STATE[state].name}</Status>
            {tier.hidden && <Status>Hidden</Status>}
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
              {tier.inBaskets ? `${num(tier.inBaskets)} in baskets, ` : ""}
              {num(left(e, tier))} left
            </span>
          </span>
        </span>
        {onOpen && <MoreHorizontal aria-hidden />}
      </button>
    </li>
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
  const free = e.orders.filter((o) => (o.gift ?? o.free) && o.state === "paid");
  const mine = may(e, "tickets") && (!LIVE || !isOver(e));
  const [tier, setTier] = useState(firstOpen(e));
  const [who, setWho] = useState("");
  const [tried, setTried] = useState(false);
  const [holding, setHolding] = useState(false);
  const [count, setCount] = useState("10");
  const [label, setLabel] = useState("");
  const [holdTier, setHoldTier] = useState(firstOpen(e));
  const giving = useSaving();
  const keeping = useSaving();
  const emails = who.split(/[\s,;]+/).filter(Boolean);
  const wrong = emails.filter((x) => !isAddress(x));
  const t = e.tiers.find((x) => x.id === tier);
  const room = t ? left(e, t) : 0;
  const badWho = !emails.length
    ? "Add at least one email"
    : wrong.length
      ? `Check ${wrong.join(", ")}`
      : emails.length > room
        ? `Only ${many(room, "ticket")} left. Raise the capacity or hold fewer back`
        : undefined;
  const send = async () => {
    setTried(true);
    showMistake();
    if (badWho) return;
    const people = emails.map((email) => ({ name: null, email }));
    if (
      !(await giving.run(
        () => giveTickets(e.id, tier, people),
        `${many(emails.length, "free ticket")} sent`,
      ))
    )
      return;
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
  const hold = async () => {
    const h = { tier: holdTier, count: Number(count), who: label.trim() };
    if (
      !(await keeping.run(
        () => holdBack(e, h),
        `${many(h.count, "ticket")} held for ${h.who}`,
      ))
    )
      return;
    setLabel("");
    setHolding(false);
  };
  return (
    <>
      <Head
        title="Held back"
        note="Off sale until you release them. Good for press, sponsors and people you always forget."
        action={
          mine && (
            <Btn small kind="soft" onClick={() => setHolding(true)}>
              Hold some back
            </Btn>
          )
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
              cell: (h) =>
                mine && (
                  <Btn
                    small
                    kind="soft"
                    onClick={async () => {
                      if (await tap(() => release(e, h.id)))
                        toast(`${many(h.count, "ticket")} back on sale`, {
                          label: "Undo",
                          run: () => void tap(() => holdBack(e, h)),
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
          mine && (
            <Btn small onClick={add}>
              Give a free ticket
            </Btn>
          )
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
      {LIVE && free.length > 12 && (
        <KitLink
          to={eventPath(e.id, "attendees?show=free")}
          className="k-link justify-self-start"
        >
          See all {num(free.length)}
        </KitLink>
      )}
      <Sheet
        open={adding}
        onClose={close}
        title="Give a free ticket"
        actions={
          <Btn busy={giving.busy} onClick={send} disabled={!e.tiers.length}>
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
            <FormAlert message={giving.error} />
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
            busy={keeping.busy}
            disabled={!!badHold || !label.trim()}
            onClick={hold}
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
          <FormAlert message={keeping.error} />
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
  const mine = may(e, "tickets") && (!LIVE || !isOver(e));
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
  const [busy, setBusy] = useState(false);
  const offer = async (ids: string[]) => {
    // The button moves on to the next people, so a second press would reach further down the list.
    if (tooSoon() || busy) return;
    setBusy(true);
    let sent = 0;
    let refused = false;
    // One at a time, so an offer never promises a ticket the one before it took.
    for (const id of ids) {
      const x = findEvent(e.id);
      const w = x?.waiting.find((o) => o.id === id);
      const t = x && w && room(x, w);
      if (!t) continue;
      refused = !(await tap(() => offerTo(x, w, t)));
      if (refused) break;
      sent++;
    }
    setBusy(false);
    if (sent || !refused)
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
          mine &&
          ready.length > 0 && (
            <Btn
              small
              busy={busy}
              onClick={() => void offer(ready.map((w) => w.id))}
            >
              Offer to the next {ready.length}
            </Btn>
          )
        }
      />
      {may(e, "run") && (
        <div className="max-w-xl">
          <Toggle
            title="Let people join when something sells out"
            on={e.waitOn}
            onChange={(waitOn) =>
              void tap(
                () => openWaiting(e, waitOn),
                waitOn ? "Waiting list open" : "Waiting list closed",
              )
            }
          />
        </div>
      )}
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
                  {w.state === "offered" &&
                    w.until &&
                    ` until ${clock(w.until.slice(11, 16))}, ${shortDay(w.until)}`}
                </Status>
              ),
            },
            {
              head: "",
              cell: (w) => {
                if (LIVE && mine && w.state === "offered")
                  return (
                    <Btn
                      small
                      kind="soft"
                      onClick={() =>
                        void tap(
                          () => takeBackOffer(e, w.id),
                          `Offer to ${w.name} taken back`,
                        )
                      }
                    >
                      Take it back
                    </Btn>
                  );
                if (w.state !== "waiting" || !mine) return null;
                const t = room(e, w);
                return t ? (
                  <Btn small kind="soft" onClick={() => void offer([w.id])}>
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

function OrderSheet({ onClose }: { onClose: () => void }) {
  const e = useEv();
  const [tiers, setTiers] = useState(e.tiers);
  const { busy, error, run } = useSaving();
  return (
    <Sheet
      open
      onClose={onClose}
      title="Change the order"
      actions={
        <Btn
          busy={busy}
          onClick={async () => {
            if (await run(() => orderTickets(e, tiers), "Order saved"))
              onClose();
          }}
        >
          Save
        </Btn>
      }
    >
      <p className="k-soft mb-4 leading-relaxed">
        People see them in this order on your page. Drag one by its handle.
      </p>
      <SortList
        label="Tickets, in order"
        items={tiers}
        keyOf={(t) => t.id}
        nameOf={(t) => t.name}
        onOrder={setTiers}
      >
        {(t) => (
          <div className="ev-q">
            <span className="ask">
              <b>{t.name}</b>
              <small>{t.price ? money(t.price, e.currency) : "Free"}</small>
            </span>
          </div>
        )}
      </SortList>
      <FormAlert message={error} />
    </Sheet>
  );
}

export function Tickets() {
  const e = useEv();
  useTitle(`Tickets, ${e.name}`);
  const empty = useShow() === "empty";
  const { tab, pick, adding, add, close } = useTab(
    TABS.filter((t) => shown(e, t)),
  );
  const mine = may(e, "tickets") && (!LIVE || !isOver(e));
  const [open, setOpen] = useState<string | null>(null);
  const [pausing, setPausing] = useState(false);
  const [sorting, setSorting] = useState(false);
  const { busy, error, run } = useSaving();
  const tiers = empty ? [] : e.tiers;
  const tier = tiers.find((t) => t.id === open) ?? null;
  const running = tiers.filter(
    (t) => !t.paused && ["onsale", "early"].includes(tierState(e, t)),
  );
  return (
    <Page
      title="Tickets"
      actions={
        tab === "tickets" &&
        mine &&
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
          { id: "tickets" as const, name: "Tickets", count: tiers.length },
          {
            id: "codes" as const,
            name: LIVE ? "Codes" : "Promo codes",
            count: e.promos.length + (e.accessCodes?.length ?? 0),
          },
          { id: "free" as const, name: "Held and guest list" },
          {
            id: "waiting" as const,
            name: "Waiting list",
            count: e.waiting.filter((w) => w.state === "waiting").length,
          },
          { id: "checkout" as const, name: "At checkout" },
        ].filter((t) => shown(e, t.id))}
      />
      {tab === "tickets" &&
        (tiers.length ? (
          <>
            <ul className="ev-stubs">
              {tiers.map((t) => (
                <Stub
                  key={t.id}
                  tier={t}
                  onOpen={mine ? () => setOpen(t.id) : undefined}
                />
              ))}
            </ul>
            {mine && !isOver(e) && (
              <div className="k-acts">
                {running.length > 0 ? (
                  <Btn kind="ghost" onClick={() => setPausing(true)}>
                    Pause all sales
                  </Btn>
                ) : (
                  tiers.some((t) => t.paused) && (
                    <Btn
                      onClick={() =>
                        void tap(
                          () => pauseAll(e, false),
                          "Sales are open again",
                        )
                      }
                    >
                      Open sales again
                    </Btn>
                  )
                )}
                {LIVE && tiers.length > 1 && (
                  <Btn kind="ghost" onClick={() => setSorting(true)}>
                    Change the order
                  </Btn>
                )}
              </div>
            )}
          </>
        ) : (
          <Empty
            title="No tickets yet"
            actions={mine && <Btn onClick={add}>Create a ticket</Btn>}
          >
            Start with one: a name, a price and how many. Add early birds and
            groups after.
          </Empty>
        ))}
      {tab === "codes" && <Codes adding={adding} add={add} close={close} />}
      {LIVE && tab === "codes" && may(e, "tickets") && <AccessCodes />}
      {tab === "free" && (
        <HeldAndFree adding={adding} add={add} close={close} />
      )}
      {tab === "waiting" && <Waiting />}
      {tab === "checkout" && <AtCheckout />}
      {sorting && <OrderSheet onClose={() => setSorting(false)} />}
      {tab === "tickets" && mine && (tier || adding) && (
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
        busy={busy}
        onConfirm={async () => {
          if (await run(() => pauseAll(e, true), "All sales paused"))
            setPausing(false);
        }}
      >
        Your page stays up, but nobody can buy until you open sales again.
        Tickets already sold still work. The last day to change your mind is{" "}
        {e.start ? day(e.start) : "the event day"}.
        {error && (
          <div className="mt-4 text-(--text)">
            <FormAlert message={error} />
          </div>
        )}
      </Confirm>
    </Page>
  );
}
