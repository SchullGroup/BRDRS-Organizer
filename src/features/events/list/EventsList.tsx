import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Btn, Empty, Loading, Outcome, Page, RowLink, Tabs } from "@/kit/kit";
import { KitLink } from "@/kit/link";
import { Mascot } from "@/kit/Mascot";
import { eventPath } from "@/config/navigation";
import {
  countdown,
  many,
  money,
  num,
  pct,
  useShow,
  useTitle,
  when,
  whereabouts,
} from "../lib";
import { EventStatus, Meter } from "../parts/bits";
import { cameIn, isOver, jobs, totals, isDraft } from "../stats";
import { useList } from "../live/keep";
import { mayOpen } from "../live/may";
import { useEvents } from "../store";
import type { Ev } from "../types";
import { CompanyNews } from "./Company";
import "../events.css";

type Tab = "upcoming" | "drafts" | "past";

/** The next thing you're running, as big as it deserves. */
function Next({ e }: { e: Ev }) {
  const t = totals(e);
  const live = e.status === "live";
  // Door staff only get the scanner, and none of the figures.
  const door = e.role === "door";
  const came = cameIn(e);
  return (
    <article className="ev-next">
      <img src={e.cover} alt="" />
      <div className="top">
        <EventStatus e={e} />
      </div>
      <div className="words">
        <p className="k-hot">
          {live
            ? "Tonight"
            : e.start && e.status !== "postponed" && countdown(e.start)}
        </p>
        <h2>
          <KitLink to={eventPath(e.id)}>{e.name}</KitLink>
        </h2>
        <p>
          {when(e)}, {whereabouts(e)}
        </p>
      </div>
      <div className="side">
        {!door && (
          <>
            <b>{live ? num(came) : num(t.tickets)}</b>
            <span>
              {live
                ? `inside, of ${num(t.people)} expected`
                : `of ${num(t.capacity)} tickets sold`}
            </span>
            <Meter
              value={live ? came : t.tickets}
              max={live ? t.people : t.capacity}
              label={`${pct(live ? came : t.tickets, live ? t.people : t.capacity)}% full`}
            />
          </>
        )}
        <div className="k-acts mt-2">
          <Btn
            kind="white"
            to={eventPath(
              e.id,
              door ? "scan" : live && mayOpen(e, "check-in") ? "check-in" : "",
            )}
          >
            {door
              ? "Open the scanner"
              : live && mayOpen(e, "check-in")
                ? "Watch the door"
                : "Open event"}
          </Btn>
        </div>
      </div>
    </article>
  );
}

export function EventsList() {
  useTitle("Your events");
  const all = useEvents();
  const show = useShow();
  const { going, again } = useList();
  const [params] = useSearchParams();
  const asked = params.get("tab");
  const [tab, setTab] = useState<Tab>(
    asked === "drafts" || asked === "past" ? asked : "upcoming",
  );
  const q = (params.get("q") ?? "").trim().toLowerCase();
  if (show === "loading" || (!show && going === "loading"))
    return <Loading>Getting your events</Loading>;
  if (show === "error" || (!show && going !== "ready"))
    return (
      <Outcome
        mood="oops"
        title="We couldn’t load your events"
        actions={
          <Btn onClick={() => (show ? location.assign("/events") : again())}>
            Try again
          </Btn>
        }
      >
        Nothing has changed on your events. Check your connection, then try
        again.
      </Outcome>
    );
  const events = show === "empty" ? [] : all;

  if (!events.length)
    return (
      <div className="ev-first">
        <div>
          <h1 className="k-h1">Put something on</h1>
          <p className="k-intro">
            Fete, summit, night market or supper table. Set it up here, sell
            tickets on BRDRS, and run the door from your phone.
          </p>
          <div className="k-acts mt-7">
            <Btn to="/events/new">Create your first event</Btn>
          </div>
          <p className="k-soft mt-5 text-[15px]">
            It stays a draft until you publish it.
          </p>
        </div>
        <Mascot mood="hello" size={260} />
      </div>
    );

  const byStart = (a: Ev, b: Ev) =>
    (a.start ?? "9").localeCompare(b.start ?? "9");
  const lists: Record<Tab, Ev[]> = {
    upcoming: events.filter((e) => !isDraft(e) && !isOver(e)).sort(byStart),
    drafts: events.filter(isDraft).sort(byStart),
    past: events.filter(isOver).sort((a, b) => byStart(b, a)),
  };
  const found = q
    ? events.filter((e) =>
        `${e.name} ${e.city} ${e.venue}`.toLowerCase().includes(q),
      )
    : null;
  const [next, ...rest] = lists.upcoming;

  return (
    <Page
      title="Your events"
      actions={<Btn to="/events/new">Create event</Btn>}
    >
      <CompanyNews />
      {found ? (
        found.length ? (
          <div className="k-card flush">
            {found.map((e) => (
              <RowLink
                key={e.id}
                to={eventPath(e.id)}
                img={e.cover}
                title={e.name}
                note={`${when(e)}, ${e.city}`}
                end={<EventStatus e={e} />}
              />
            ))}
          </div>
        ) : (
          <Empty
            title={`No event called “${params.get("q")}”`}
            actions={
              <Btn kind="soft" to="/events">
                Show all events
              </Btn>
            }
          >
            Search by name, city or venue.
          </Empty>
        )
      ) : (
        <>
          <Tabs
            label="Events"
            value={tab}
            onPick={setTab}
            items={[
              {
                id: "upcoming",
                name: "Upcoming",
                count: lists.upcoming.length,
              },
              { id: "drafts", name: "Drafts", count: lists.drafts.length },
              { id: "past", name: "Past", count: lists.past.length },
            ]}
          />
          {tab === "upcoming" &&
            (next ? (
              <>
                <Next e={next} />
                {rest.length > 0 && (
                  <div className="ev-pair">
                    {rest.map((e) => {
                      const t = totals(e);
                      return (
                        <KitLink
                          key={e.id}
                          to={eventPath(e.id)}
                          className="ev-up"
                        >
                          <span className="pic">
                            <img src={e.cover} alt="" />
                          </span>
                          <span className="k-hot">
                            {e.status === "onsale" && e.start ? (
                              countdown(e.start)
                            ) : (
                              <EventStatus e={e} />
                            )}
                          </span>
                          <b>{e.name}</b>
                          <span className="k-soft">
                            {when(e)}, {e.city || "venue not set"}
                          </span>
                          {e.role !== "door" && (
                            <>
                              <Meter
                                value={t.tickets}
                                max={t.capacity}
                                label={`${pct(t.tickets, t.capacity)}% sold`}
                              />
                              <span className="nums">
                                <span>
                                  {num(t.tickets)} of {num(t.capacity)} sold
                                </span>
                                <span>{money(t.net, e.currency)}</span>
                              </span>
                            </>
                          )}
                        </KitLink>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <Empty
                title="Nothing coming up"
                actions={<Btn to="/events/new">Create event</Btn>}
              >
                Publish a draft and it moves here.
              </Empty>
            ))}
          {tab === "drafts" &&
            (lists.drafts.length ? (
              <div className="k-card flush">
                {lists.drafts.map((e) => {
                  const list = jobs(e);
                  const open = list.filter((j) => !j.done);
                  const first = open.find((j) => j.must) ?? open[0];
                  return (
                    <RowLink
                      key={e.id}
                      to={eventPath(e.id)}
                      img={e.cover}
                      title={e.name}
                      note={
                        e.role === "door"
                          ? when(e)
                          : e.status === "checking"
                            ? "We’ll email you when it’s been read"
                            : e.status === "changes"
                              ? (e.note ?? "BRDRS asked for a change")
                              : first
                                ? `Next: ${first.title.toLowerCase()}`
                                : "Ready to publish"
                      }
                      end={
                        e.status === "draft" && e.role !== "door" ? (
                          <span className="k-soft text-sm">
                            {list.length - open.length} of {list.length} done
                          </span>
                        ) : (
                          <EventStatus e={e} />
                        )
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <Empty
                title="No drafts"
                actions={<Btn to="/events/new">Create event</Btn>}
              >
                New events start here and stay private until you publish them.
              </Empty>
            ))}
          {tab === "past" &&
            (lists.past.length ? (
              <div className="k-card flush">
                {lists.past.map((e) => {
                  const t = totals(e);
                  return (
                    <RowLink
                      key={e.id}
                      to={eventPath(
                        e.id,
                        e.status === "finished" && e.role !== "door"
                          ? "summary"
                          : "",
                      )}
                      img={e.cover}
                      title={e.name}
                      note={`${when(e)}, ${e.city}`}
                      end={
                        e.status === "finished" && e.role !== "door" ? (
                          <span className="text-right">
                            <b>{money(t.net, e.currency)}</b>
                            <small>{many(t.tickets, "ticket")}</small>
                          </span>
                        ) : (
                          <EventStatus e={e} />
                        )
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <Empty title="Nothing finished yet" mood="waiting">
                Once an event is over, its results and survey answers live here.
              </Empty>
            ))}
        </>
      )}
    </Page>
  );
}
