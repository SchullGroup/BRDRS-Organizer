import { useSearchParams } from "react-router-dom";
import {
  CalendarClock,
  EyeOff,
  Gift,
  Link2,
  Megaphone,
  ScanLine,
  Tag,
  Trash2,
  XCircle,
} from "lucide-react";
import { Btn, Card, Lines, Notice, RowLink } from "@/kit/kit";
import { LineChart } from "@/kit/charts";
import { KitLink } from "@/kit/link";
import { toast } from "@/kit/toast";
import { eventPath } from "@/config/navigation";
import {
  clock,
  copy,
  countdown,
  day,
  daysTo,
  liveUrl,
  many,
  money,
  num,
  pct,
  TODAY,
  useTitle,
  when,
  whereabouts,
  sentence,
} from "../lib";
import { EventStatus, Head, Meter } from "../parts/bits";
import { useEv } from "../parts/useEv";
import {
  byDay,
  held,
  inside,
  jobs,
  left,
  needs,
  sold,
  tierState,
  totals,
} from "../stats";
import type { Ev } from "../types";
import { Plans, type Plan } from "./Plans";

function Jobs({ e }: { e: Ev }) {
  const list = jobs(e);
  const draft = e.status === "draft";
  const open = [...list.filter((j) => !j.done), ...(draft ? [] : needs(e))];
  const done = list.filter((j) => j.done);
  return (
    <Card
      title={draft ? "Before you publish" : "To do before the day"}
      action={
        draft && (
          <span className="k-soft text-[15px]">
            {done.length} of {list.length} done
          </span>
        )
      }
    >
      {!open.length && (
        <p className="k-soft leading-relaxed">
          Nothing is waiting on you. New refund requests and vendor questions
          show up here.
        </p>
      )}
      <ul className="ev-jobs">
        {[...open, ...(draft ? done : [])].map((j) => (
          <li key={j.id} data-done={j.done ? "" : undefined}>
            <KitLink to={eventPath(e.id, j.to)}>
              <span className="box" />
              <span>
                <b>{j.title}</b>
                <small>{j.done ? "Done" : j.note}</small>
              </span>
              {j.must && !j.done && <span className="need">Needed</span>}
            </KitLink>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const STATE_WORDS = {
  onsale: "",
  soldout: "Sold out",
  early: "Not open yet",
  ended: "Ended",
  paused: "Paused",
};
function Sales({ e }: { e: Ev }) {
  const t = totals(e);
  const d = byDay(e, 21);
  const week = d.tickets.slice(-7).reduce((a, b) => a + b, 0);
  return (
    <Card
      title="Sales so far"
      action={
        <KitLink to={eventPath(e.id, "sales")} className="k-link">
          See all sales
        </KitLink>
      }
    >
      <div className="ev-sofar">
        <div>
          <b>{num(t.tickets)}</b>
          <span>of {num(t.capacity)} tickets</span>
        </div>
        <div>
          <b>{money(t.net, e.currency)}</b>
          <span>after refunds, before fees</span>
        </div>
        <div>
          <b>{num(week)}</b>
          <span>
            {e.status === "finished"
              ? "sold in the final week"
              : "sold in the last 7 days"}
          </span>
        </div>
      </div>
      <LineChart
        label={`Tickets sold each day for ${d.days.length} days, up to ${d.days[d.days.length - 1]}`}
        days={d.days}
        series={[{ name: "Tickets", values: d.tickets }]}
        height={200}
      />
      <ul className="ev-tierlines">
        {e.tiers.map((tier) => (
          <li key={tier.id}>
            <span>
              <b>{tier.name}</b>
              <small>
                {STATE_WORDS[tierState(e, tier)] ||
                  `${num(left(e, tier))} left`}
              </small>
            </span>
            <Meter
              value={sold(e, tier)}
              held={held(e, tier)}
              max={tier.capacity}
              label={`${pct(sold(e, tier), tier.capacity)}% sold`}
            />
            <span className="n">
              {num(sold(e, tier))} of {num(tier.capacity)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Tonight({ e }: { e: Ev }) {
  const t = totals(e);
  const n = inside(e, TODAY).length;
  return (
    <section className="ev-tonight">
      <div>
        <b>{num(n)}</b>
        <p>people inside, {num(t.people - n)} still to come</p>
      </div>
      <Meter
        value={n}
        max={t.people}
        label={`${pct(n, t.people)}% have arrived`}
      />
      <div className="k-acts">
        <Btn to={eventPath(e.id, "scan")}>
          <ScanLine aria-hidden />
          Open the scanner
        </Btn>
        <Btn kind="soft" to={eventPath(e.id, "check-in")}>
          Watch the door
        </Btn>
        <Btn kind="soft" to={eventPath(e.id, "announcements?new=1")}>
          Message everyone inside
        </Btn>
      </div>
    </section>
  );
}

function StateNotice({ e }: { e: Ev }) {
  const asked = e.orders.filter((o) => o.asked).length;
  const back = e.orders.reduce((n, o) => n + o.refunded, 0);
  if (e.status === "postponed")
    return (
      <Notice
        tone="warn"
        title="Postponed, new date to follow"
        actions={
          <>
            <Btn small to={eventPath(e.id, "details#when")}>
              Set the new date
            </Btn>
            <Btn small kind="soft" to={eventPath(e.id, "orders?tab=asked")}>
              See refund requests
            </Btn>
          </>
        }
      >
        {sentence(e.change?.reason)}{" "}
        {e.change?.was && `It was due on ${day(e.change.was, true)}. `}
        Sales are paused. {many(
          totals(e).people,
          "person",
          "people",
        )} still {totals(e).people === 1 ? "has a ticket" : "have tickets"}, and{" "}
        {asked
          ? `${many(asked, "order")} ${asked === 1 ? "has" : "have"} asked for a refund`
          : "nobody has asked for a refund"}
        .
        {e.change?.refundsUntil &&
          ` They can ask until ${day(e.change.refundsUntil, true)}.`}
      </Notice>
    );
  if (e.status === "cancelled")
    return (
      <Notice
        tone="bad"
        title="This event is cancelled"
        actions={
          <Btn small kind="soft" to={eventPath(e.id, "orders")}>
            See the refunds
          </Btn>
        }
      >
        {sentence(e.change?.reason)}{" "}
        {many(e.orders.filter((o) => o.refunded).length, "order")} refunded.{" "}
        {money(Math.max(back, e.change?.returned ?? 0), e.currency)} went back
        in all
        {(e.change?.returned ?? 0) > back &&
          ", with costumes, merch and stands"}
        . The codes no longer work.
      </Notice>
    );
  if (e.status === "unpublished")
    return (
      <Notice
        tone="warn"
        title="Your page is down"
        actions={
          <Btn small to="?do=publish">
            Publish again
          </Btn>
        }
      >
        Nobody new can buy.{" "}
        {many(
          totals(e).people,
          "person still has a ticket",
          "people still have tickets",
        )}
        .
      </Notice>
    );
  if (e.change?.was && e.status === "onsale")
    return (
      <Notice tone="good" title={`Moved from ${day(e.change.was)}`}>
        Ticket holders have been told, and their tickets work on the new date.
        {e.change.refundsUntil &&
          ` They can ask for a refund until ${day(e.change.refundsUntil, true)}.`}
      </Notice>
    );
  return null;
}

export function EventHome() {
  const e = useEv();
  const [params, setParams] = useSearchParams();
  useTitle(e.name);
  const asked = params.get("do");
  const plan =
    asked &&
    ["publish", "unpublish", "postpone", "cancel", "delete"].includes(asked)
      ? (asked as Plan)
      : null;
  const open = (next: Plan | null) =>
    setParams(next ? { do: next } : {}, { replace: true });
  const share = async () =>
    toast(
      (await copy(liveUrl(e)))
        ? "Link copied"
        : "We couldn’t copy the link. Open the live page and copy it there",
    );
  const selling =
    e.status === "onsale" ||
    e.status === "live" ||
    e.status === "unpublished" ||
    e.status === "postponed";
  const n = e.start ? daysTo(e.start) : null;

  return (
    <div className="k-page">
      <header className="ev-cover">
        <img src={e.cover} alt="" />
        <div className="words">
          <EventStatus e={e} />
          <h1 tabIndex={-1}>{e.name}</h1>
          <p>
            {when(e)}
            {e.start &&
              e.status !== "postponed" &&
              `, from ${clock(e.start.slice(11))}`}
          </p>
          <p>{whereabouts(e)}</p>
        </div>
        {n !== null &&
          n > 0 &&
          !["cancelled", "postponed"].includes(e.status) && (
            <p className="days">
              <b>{n}</b>
              {n === 1 ? "day to go" : "days to go"}
            </p>
          )}
      </header>

      <div className="ev-doing">
        {e.status === "draft" && (
          <Btn onClick={() => open("publish")}>Publish event</Btn>
        )}
        {(e.status === "onsale" || e.status === "live") && (
          <Btn href={liveUrl(e)}>View live page</Btn>
        )}
        {e.status === "finished" && (
          <Btn to={eventPath(e.id, "summary")}>See how it went</Btn>
        )}
        {e.status !== "cancelled" && (
          <Btn kind="soft" to={eventPath(e.id, "page")}>
            Edit the page
          </Btn>
        )}
        {selling && e.status !== "postponed" && (
          <>
            <Btn kind="soft" onClick={share}>
              <Link2 aria-hidden />
              Copy link
            </Btn>
            <Btn kind="soft" to={eventPath(e.id, "announcements?new=1")}>
              <Megaphone aria-hidden />
              Announce
            </Btn>
            <Btn kind="soft" to={eventPath(e.id, "tickets?tab=free&new=1")}>
              <Gift aria-hidden />
              Give a ticket
            </Btn>
            <Btn kind="soft" to={eventPath(e.id, "tickets?tab=codes&new=1")}>
              <Tag aria-hidden />
              Promo code
            </Btn>
          </>
        )}
      </div>

      <StateNotice e={e} />
      {e.status === "live" && <Tonight e={e} />}

      {e.status === "cancelled" ? null : e.status === "draft" ? (
        <div className="ev-two">
          <Jobs e={e} />
          <Card title="What you have so far">
            <Lines
              rows={[
                { label: "Dates", value: when(e) },
                { label: "Venue", value: whereabouts(e) },
                {
                  label: "Tickets",
                  value: e.tiers.length
                    ? e.tiers.map((t) => t.name).join(", ")
                    : "None yet",
                },
                {
                  label: "Line-up",
                  value: e.people.length
                    ? many(e.people.length, "name")
                    : "Nobody yet",
                },
                {
                  label: "Age",
                  value: e.age === "all" ? "All ages" : `${e.age} and over`,
                },
              ]}
            />
          </Card>
        </div>
      ) : (
        <div className="ev-two">
          <Sales e={e} />
          <div className="ev-gap">
            {e.status !== "finished" && e.status !== "live" && <Jobs e={e} />}
            {(e.status === "live" || e.status === "finished") && (
              <Card title="What’s on">
                <Lines
                  rows={
                    e.sessions.length
                      ? e.sessions.map((s) => ({
                          label: clock(s.start),
                          value: s.title,
                        }))
                      : [{ label: "Programme", value: "Not added" }]
                  }
                />
              </Card>
            )}
          </div>
        </div>
      )}

      {!["finished", "cancelled", "live"].includes(e.status) && (
        <section className="grid gap-4">
          <Head
            title={
              e.status === "draft" ? "Changed your mind?" : "If plans change"
            }
          />
          <div className="k-card flush">
            {e.status === "draft" ? (
              <RowLink
                onClick={() => open("delete")}
                icon={<Trash2 aria-hidden className="ev-ico" />}
                title="Delete this draft"
                note="Nobody has bought a ticket, so nobody is told"
              />
            ) : (
              <>
                {e.status !== "postponed" && (
                  <RowLink
                    onClick={() => open("postpone")}
                    icon={<CalendarClock aria-hidden className="ev-ico" />}
                    title="Postpone"
                    note="Tickets move to the new date, and everyone is told"
                  />
                )}
                {e.status === "onsale" && (
                  <RowLink
                    onClick={() => open("unpublish")}
                    icon={<EyeOff aria-hidden className="ev-ico" />}
                    title="Take the page down"
                    note="Stops new sales. People keep the tickets they have"
                  />
                )}
                <RowLink
                  onClick={() => open("cancel")}
                  icon={<XCircle aria-hidden className="ev-ico" data-bad="" />}
                  title="Cancel the event"
                  note={`Refunds ${many(totals(e).people, "person", "people")} in full`}
                />
              </>
            )}
          </div>
        </section>
      )}
      {e.start && n !== null && n < 0 && e.status === "finished" && (
        <p className="k-soft">Finished {countdown(e.start)}.</p>
      )}
      <Plans plan={plan} e={e} onClose={() => open(null)} />
    </div>
  );
}
