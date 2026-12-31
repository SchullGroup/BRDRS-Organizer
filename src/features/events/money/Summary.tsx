import { BarList, LineChart } from "@/kit/charts";
import { Btn, Card, Outcome, Page, Stats } from "@/kit/kit";
import { Mascot } from "@/kit/Mascot";
import { LIVE } from "@/config/env";
import { toast } from "@/kit/toast";
import { useNavigate } from "react-router-dom";
import { downloadCsv } from "@/lib/csv";
import { eventPath } from "@/config/navigation";
import { arrivals, byCity, expected, inside, sold, totals } from "../stats";
import {
  clock,
  day,
  eventDays,
  many,
  money,
  num,
  pct,
  useTitle,
  when,
} from "../lib";
import { blank } from "../blank";
import { at } from "../live/load";
import { may } from "../live/may";
import { useSaving } from "../live/saving";
import { useGet } from "../live/useGet";
import { FormAlert } from "@/components/ui/FormAlert";
import { useEv } from "../parts/useEv";
import { addEvent } from "../store";
import { copyEvent } from "../list/actions";
import { NO_CITIES, whereKnown } from "./cities";

/** How it went, once it's over. */
export function Summary() {
  const e = useEv();
  const go = useNavigate();
  useTitle(`How it went, ${e.name}`);
  const days = eventDays(e);
  const { got: door } = useGet<{ arrivals: { at: string; in: number }[] }>(
    LIVE && e.status === "finished" && days[0]
      ? `${at(e.id)}/door/counts?day=${days[0]}`
      : null,
  );
  const { busy, error, run } = useSaving();
  if (e.status !== "finished")
    return (
      <Outcome
        mood="waiting"
        title="Not over yet"
        actions={
          <>
            <Btn to={eventPath(e.id)}>Event home</Btn>
            <Btn kind="soft" to={eventPath(e.id, "sales")}>
              See sales so far
            </Btn>
          </>
        }
      >
        {days.length
          ? `Your summary is ready the morning after ${day(days[days.length - 1])}.`
          : "Set your dates first. Your summary comes after."}
      </Outcome>
    );
  const t = totals(e);
  const came =
    e.sums?.came ?? days.reduce((n, d) => n + inside(e, d).length, 0);
  const due = e.sums
    ? t.people
    : days.reduce((n, d) => n + expected(e, d).length, 0);
  const flow = door
    ? {
        times: door.arrivals.map((a) => a.at),
        values: door.arrivals.map((a) => a.in),
      }
    : arrivals(e, days[0]);
  /** Not every real event scans at the door, and then nobody can say who came. */
  const scanned = !LIVE || came > 0;
  const a = e.survey.answers;
  const stars = e.survey.questions.find((q) => q.kind === "stars");
  const tally = stars && a ? (a.tally[stars.id] ?? []) : [];
  const score = tally.length
    ? tally.reduce((n, v, i) => n + v * (5 - i), 0) /
      tally.reduce((n, v) => n + v, 0)
    : null;
  const cities = byCity(e).filter(whereKnown);
  const all = cities.reduce((n, c) => n + c.value, 0);
  const best = [...e.tiers].sort((x, y) => sold(e, y) - sold(e, x))[0];
  const again = async () => {
    if (LIVE) {
      let id = "";
      if (
        await run(async () => {
          id = await copyEvent(e.id);
        }, "New draft made from this one")
      )
        void go(eventPath(id));
      return;
    }
    // Same look, words, gates and tickets. People, orders and dates start fresh.
    const id = addEvent(
      blank({
        name: `${e.name} again`,
        kind: e.kind,
        host: e.host,
        world: e.world,
        currency: e.currency,
        city: e.city,
        venue: e.venue,
        address: e.address,
        at: e.at,
        cover: e.cover,
        blurb: e.blurb,
        age: e.age,
        ageNote: e.ageNote,
        gates: e.gates,
        rooms: e.rooms,
        tiers: e.tiers.map((x) => ({
          ...x,
          opens: null,
          closes: null,
          days: [],
          paused: false,
        })),
        places: e.places,
        plan: e.plan,
        page: {
          saved: { ...e.page.saved, title: `${e.name} again` },
          live: null,
          at: null,
        },
      }),
    );
    toast("New draft made from this one");
    void go(eventPath(id));
  };
  const save = () => {
    downloadCsv(`${e.id}-summary.csv`, [
      ["Measure", "Value"],
      ["Came", scanned ? came : "Not scanned"],
      ["Tickets", t.tickets],
      [`Kept (${e.currency})`, t.net],
      [`Refunded (${e.currency})`, t.refunded],
      ["Survey score", score?.toFixed(1) ?? ""],
      ...cities.map((c) => [`Tickets from ${c.name}`, c.value]),
    ]);
    toast("Summary exported");
  };
  return (
    <Page>
      <section className="ev-over">
        <img src={e.cover} alt="" />
        <div>
          <p>
            {e.name}, {when(e)}
          </p>
          <h1 tabIndex={-1}>
            {scanned
              ? `${num(came)} people came`
              : `${many(due, "person", "people")} had a ticket`}
          </h1>
        </div>
        <Mascot mood="happy" size={150} />
      </section>
      <Stats
        label="How it went"
        items={[
          {
            label: "Ticket money",
            value: money(t.net, e.currency),
            note: "After refunds, before fees",
          },
          ...(scanned
            ? [
                {
                  label: "Turned up",
                  value: `${pct(came, due)}%`,
                  note: `${many(due - came, "person", "people")} didn’t`,
                },
              ]
            : []),
          ...(score
            ? [
                {
                  label: "Survey score",
                  value: score.toFixed(1),
                  note: `out of 5, from ${many(a?.replies ?? 0, "reply", "replies")}`,
                },
              ]
            : []),
        ]}
      />
      <div className="ev-two">
        <Card
          title="How the door went"
          note={
            flow.values.length > 0 &&
            `Busiest from ${clock(flow.times[flow.values.indexOf(Math.max(...flow.values))].padStart(5, "0"))}. Worth another pair of hands then.`
          }
        >
          {flow.values.length || !LIVE ? (
            <LineChart
              label="People coming in"
              days={flow.times.map((x) => clock(x.padStart(5, "0")))}
              series={[{ name: "People", values: flow.values }]}
            />
          ) : (
            <p className="k-soft leading-relaxed">
              Nobody was scanned in, so there’s nothing to show here. Next time,
              give your door staff the scanner from Check-in.
            </p>
          )}
        </Card>
        <Card title="Where they came from">
          {all || !LIVE ? (
            <BarList
              label="Tickets by city"
              items={cities}
              format={(n) => `${pct(n, all)}%`}
            />
          ) : (
            <p className="k-soft leading-relaxed">{NO_CITIES}</p>
          )}
        </Card>
      </div>
      <div className="ev-next3">
        <section>
          <h2>Say thank you</h2>
          <p>Everyone’s still talking about it. Send a note while they are.</p>
          <div className="k-acts">
            {may(e, "news") && (
              <Btn kind="soft" to={eventPath(e.id, "announcements?new=1")}>
                Write a thank you
              </Btn>
            )}
            {a && (
              <Btn kind="ghost" to={eventPath(e.id, "survey")}>
                Read the survey
              </Btn>
            )}
          </div>
        </section>
        <section>
          <h2>Do it again</h2>
          <p>
            Copy the look, tickets and gates into a new draft.
            {best && sold(e, best) > 0 && ` ${best.name} sold best this time.`}
          </p>
          {may(e, "run") ? (
            <Btn busy={busy} onClick={again}>
              Start the next one
            </Btn>
          ) : (
            <p className="k-soft">An owner or a manager can start it.</p>
          )}
          <FormAlert message={error} />
        </section>
        <section>
          <h2>Keep the numbers</h2>
          <p>One file for your sponsors or your accountant.</p>
          <Btn kind="soft" onClick={save}>
            Export the summary
          </Btn>
        </section>
      </div>
    </Page>
  );
}
