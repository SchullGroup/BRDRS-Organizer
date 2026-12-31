import { useSearchParams } from "react-router-dom";
import {
  CalendarClock,
  CopyPlus,
  EyeOff,
  Gift,
  Link2,
  Megaphone,
  ScanLine,
  Tag,
  Trash2,
  Undo2,
  XCircle,
} from "lucide-react";
import { Btn, Card, Lines, Notice, RowLink } from "@/kit/kit";
import { LineChart } from "@/kit/charts";
import { KitLink } from "@/kit/link";
import { toast } from "@/kit/toast";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { useAuth } from "@/stores/auth-context";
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
  useTitle,
  when,
  whereabouts,
  sentence,
} from "../lib";
import { may, mayOpen, type Can } from "../live/may";
import { tap } from "../live/saving";
import { EventStatus, Head, Meter } from "../parts/bits";
import { useEv } from "../parts/useEv";
import {
  askedBack,
  byDay,
  cameIn,
  held,
  isDraft,
  jobs,
  left,
  needs,
  sold,
  tierState,
  totals,
} from "../stats";
import { unpublish } from "../store";
import type { Ev } from "../types";
import { Plans, type Plan } from "./Plans";

/** What it takes to do the job on each page, which can be more than it takes to look. */
const DOES: Record<string, Can> = {
  details: "run",
  tickets: "tickets",
  page: "page",
  lineup: "page",
  stands: "page",
  map: "page",
  "check-in": "run",
  orders: "refunds",
  attendees: "people",
};
function Jobs({ e }: { e: Ev }) {
  const theirs = (j: { to: string }) =>
    may(e, DOES[j.to.split(/[?#]/)[0]] ?? "see");
  const list = jobs(e).filter(theirs);
  const draft = e.status === "draft";
  const open = [
    ...list.filter((j) => !j.done),
    ...(draft ? [] : needs(e).filter(theirs)),
  ];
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
  const n = cameIn(e);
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
        {may(e, "door") && (
          <Btn to={eventPath(e.id, "scan")}>
            <ScanLine aria-hidden />
            Open the scanner
          </Btn>
        )}
        {mayOpen(e, "check-in") && (
          <Btn kind="soft" to={eventPath(e.id, "check-in")}>
            Watch the door
          </Btn>
        )}
        {may(e, "news") && (
          <Btn kind="soft" to={eventPath(e.id, "announcements?new=1")}>
            Message everyone inside
          </Btn>
        )}
      </div>
    </section>
  );
}

function StateNotice({ e }: { e: Ev }) {
  const asked = askedBack(e);
  const back = totals(e).refunded;
  const run = may(e, "run");
  const orders = mayOpen(e, "orders");
  if (e.status === "checking")
    return (
      <Notice tone="info" title="BRDRS is checking this event">
        We read every new event before it sells, and we’ll email you when it’s
        done. You can keep working on it while you wait.
      </Notice>
    );
  if (e.status === "changes")
    return (
      <Notice
        tone="warn"
        title="BRDRS asked for a change"
        actions={
          run && (
            <Btn small to="?do=publish">
              Send it back
            </Btn>
          )
        }
      >
        {sentence(e.note ?? "")} Put it right, then send it back.
      </Notice>
    );
  if (e.status === "postponed")
    return (
      <Notice
        tone="warn"
        title="Postponed, new date to follow"
        actions={
          <>
            {run && (
              <Btn small to={eventPath(e.id, "details#when")}>
                Set the new date
              </Btn>
            )}
            {orders && (
              <Btn small kind="soft" to={eventPath(e.id, "orders?tab=asked")}>
                See refund requests
              </Btn>
            )}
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
          orders && (
            <Btn small kind="soft" to={eventPath(e.id, "orders")}>
              See the refunds
            </Btn>
          )
        }
      >
        {sentence(e.change?.reason)}{" "}
        {/* The money goes back one order at a time, after it's cancelled. */}
        {LIVE && !e.sums?.sentBack ? (
          "Anyone who paid gets it all back. "
        ) : (
          <>
            {many(
              e.sums?.sentBack ?? e.orders.filter((o) => o.refunded).length,
              "order",
            )}{" "}
            refunded.{" "}
            {money(Math.max(back, e.change?.returned ?? 0), e.currency)}{" "}
            {LIVE ? "of ticket sales went back" : "went back in all"}
            {(e.change?.returned ?? 0) > back &&
              ", with costumes, merch and stands"}
            .{" "}
          </>
        )}
        The codes no longer work.
      </Notice>
    );
  if (e.status === "unpublished")
    return (
      <Notice
        tone="warn"
        title="Your page is down"
        actions={
          run && (
            <Btn small to="?do=publish">
              Publish again
            </Btn>
          )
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
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  useTitle(e.name);
  const asked = params.get("do");
  const plan =
    asked &&
    [
      "publish",
      "unpublish",
      "postpone",
      "cancel",
      "delete",
      ...(LIVE ? ["copy"] : []),
    ].includes(asked)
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
  const run = may(e, "run");
  // A copy belongs to the same company, so it takes somebody from there.
  const copies =
    LIVE && run && e.team.some((m) => m.company && m.email === user?.email);

  // Somebody helping with one draft can't copy or delete it, so there's nothing to offer.
  const plans =
    run &&
    !["finished", "cancelled", "live"].includes(e.status) &&
    (!isDraft(e) ||
      copies ||
      may(e, "team") ||
      (LIVE && e.status === "checking"));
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
        {run && (e.status === "draft" || e.status === "changes") && (
          <Btn onClick={() => open("publish")}>
            {e.status === "changes" ? "Send it back" : "Publish event"}
          </Btn>
        )}
        {(e.status === "onsale" || e.status === "live") && (
          <Btn href={liveUrl(e)}>View live page</Btn>
        )}
        {e.status === "finished" && (
          <Btn to={eventPath(e.id, "summary")}>See how it went</Btn>
        )}
        {e.status !== "cancelled" && may(e, "page") && (
          <Btn kind="soft" to={eventPath(e.id, "page")}>
            Edit the page
          </Btn>
        )}
        {copies && ["finished", "cancelled"].includes(e.status) && (
          <Btn kind="soft" onClick={() => open("copy")}>
            <CopyPlus aria-hidden />
            Run it again
          </Btn>
        )}
        {selling && e.status !== "postponed" && (
          <>
            <Btn kind="soft" onClick={share}>
              <Link2 aria-hidden />
              Copy link
            </Btn>
            {may(e, "news") && (
              <Btn kind="soft" to={eventPath(e.id, "announcements?new=1")}>
                <Megaphone aria-hidden />
                Announce
              </Btn>
            )}
            {may(e, "tickets") && (
              <Btn kind="soft" to={eventPath(e.id, "tickets?tab=free&new=1")}>
                <Gift aria-hidden />
                Give a ticket
              </Btn>
            )}
            {may(e, "promos") && (
              <Btn kind="soft" to={eventPath(e.id, "tickets?tab=codes&new=1")}>
                <Tag aria-hidden />
                Promo code
              </Btn>
            )}
          </>
        )}
      </div>

      <StateNotice e={e} />
      {e.status === "live" && <Tonight e={e} />}

      {e.status === "cancelled" ? null : isDraft(e) ? (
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

      {plans && (
        <section className="grid gap-4">
          <Head title={isDraft(e) ? "Changed your mind?" : "If plans change"} />
          <div className="k-card flush">
            {copies && (
              <RowLink
                onClick={() => open("copy")}
                icon={<CopyPlus aria-hidden className="ev-ico" />}
                title="Copy this event"
                note="A new draft with the same page, venue and tickets"
              />
            )}
            {LIVE && e.status === "checking" && (
              <RowLink
                onClick={() =>
                  void tap(() => unpublish(e.id), "It’s a draft again")
                }
                icon={<Undo2 aria-hidden className="ev-ico" />}
                title="Take it back"
                note="BRDRS stops checking it until you publish again"
              />
            )}
            {isDraft(e) ? (
              may(e, "team") && (
                <RowLink
                  onClick={() => open("delete")}
                  icon={<Trash2 aria-hidden className="ev-ico" />}
                  title="Delete this draft"
                  note="Nobody has bought a ticket, so nobody is told"
                />
              )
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
        <p className="k-soft">
          Finished {n === -1 ? "yesterday" : countdown(e.start)}.
        </p>
      )}
      {run && <Plans plan={plan} e={e} onClose={() => open(null)} />}
    </div>
  );
}
