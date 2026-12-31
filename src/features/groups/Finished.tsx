import { useState } from "react";
import {
  Btn,
  Card,
  Field,
  Lines,
  Notice,
  Page,
  RowLink,
  Sheet,
  Status,
  TextArea,
  Toggle,
} from "@/kit/kit";
import { Mascot } from "@/kit/Mascot";
import { toast } from "@/kit/toast";
import { LIVE } from "@/config/env";
import { useAction } from "@/hooks/useAction";
import { downloadCsv } from "@/lib/csv";
import { Failed, MoneyOff, TripGate, type TripProps } from "./Gate";
import {
  day,
  going,
  less,
  money,
  names,
  nightsOf,
  some,
  spent,
  sum,
} from "./lib";
import { saveTemplate } from "./store";
import type { Template } from "./types";

export const Finished = () => (
  <TripGate>{(p) => <Done key={p.at} {...p} />}</TripGate>
);

function Done({ trip, path, does, co, blind }: TripProps) {
  const c = trip.currency,
    all = going(trip),
    others = all.filter((p) => !p.you),
    got = sum(trip.people, (p) => p.paid),
    out =
      spent(trip) + trip.fee + sum(trip.people, (p) => p.refund?.amount ?? 0),
    left = got - out;
  if (trip.status !== "finished")
    return (
      <Page
        narrow
        title="Final accounts"
        back={{ to: path(), label: trip.name }}
      >
        <Notice
          title={
            trip.status === "cancelled"
              ? "This trip was cancelled"
              : "This trip isn’t over yet"
          }
          actions={
            <Btn
              small
              to={path(trip.status === "cancelled" ? "cancel" : "collect")}
            >
              {trip.status === "cancelled"
                ? "See the refunds"
                : "See who has paid"}
            </Btn>
          }
        >
          {trip.status === "cancelled"
            ? "Everything about the money is on the refunds page."
            : `Come back after ${day(trip.end, true)} to close it, say thank you and ask for reviews.`}
        </Notice>
      </Page>
    );
  const closed = trip.returned || left === 0,
    todo = [closed, trip.thanks, trip.reviews].filter((x) => !x).length,
    wrapped = !todo;
  return (
    <Page
      title={wrapped ? "All wrapped up" : `${trip.name} is over`}
      intro={
        wrapped
          ? `${trip.name} is closed. Everything stays here if you need it.`
          : `${["", "One thing", "Two things", "Three things"][todo]} left to do. None of it takes long.`
      }
      back={{ to: path(), label: trip.name }}
    >
      <div className="groups-cheer">
        <Mascot mood="travel" size={120} />
        <div>
          <h2>
            {some(all.length, "person", "people")},{" "}
            {some(nightsOf(trip.start, trip.end), "night")}, one organiser
          </h2>
          <p>
            {co ? "You helped run it." : "That was you."}{" "}
            {blind
              ? ""
              : closed
                ? "The money is settled."
                : left > 0
                  ? `There’s ${money(left, c)} left over to give back.`
                  : `The trip cost ${money(-left, c)} more than people paid.`}
          </p>
        </div>
      </div>
      {blind ? (
        <MoneyOff
          boss={trip.people.find((p) => p.role === "organiser")?.name}
          to={path("messages")}
        />
      ) : (
        <Accounts {...{ trip, path, got, left, closed }} />
      )}
      <Thanks {...{ trip, does }} count={others.length} />
      <Reviews {...{ trip, does }} />
      <Next {...{ trip, path }} />
    </Page>
  );
}

function Accounts({
  trip,
  path,
  got,
  left,
  closed,
}: {
  trip: TripProps["trip"];
  path: TripProps["path"];
  got: number;
  left: number;
  closed: boolean;
}) {
  const c = trip.currency,
    each = money(Math.ceil(Math.abs(left) / going(trip).length), c),
    rows: [string, number][] = [
      ["Everyone paid in", got],
      ...trip.people
        .filter((p) => p.refund?.amount)
        .map((p): [string, number] => [
          `Sent back to ${p.name}`,
          -(p.refund?.amount ?? 0),
        ]),
      ...trip.costs
        .filter((x) => x.paid)
        .map((x): [string, number] => [x.title, -x.paid]),
      ...(trip.fee
        ? [["BRDRS service fee", -trip.fee] as [string, number]]
        : []),
    ];
  return (
    <Card
      title="Where the money went"
      action={closed ? <Status tone="good">Settled</Status> : undefined}
    >
      <Lines
        rows={rows.map(([label, n]) => ({
          label,
          value: n < 0 ? less(-n, c) : money(n, c),
        }))}
        total={{
          label:
            left < 0
              ? "Short by"
              : closed && !LIVE
                ? "Given back"
                : "Left over",
          value: money(Math.abs(left), c),
        }}
      />
      {!closed && (
        <p className="k-soft mt-5">
          {left < 0
            ? `Someone covered the difference. Ask everyone for ${each} each and it comes out even.`
            : "Settle up sends each person their part, sorts out who still owes who, and closes the trip."}
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-2.5">
        <Btn to={path("settlement")} kind={closed ? "soft" : undefined}>
          {closed ? "See the final statement" : "Settle up"}
        </Btn>
        <Btn
          kind="soft"
          onClick={() => {
            downloadCsv(`${trip.id}-accounts.csv`, [
              ["What", `Amount (${c})`],
              ...rows,
              [left < 0 ? "Short by" : "Left over", Math.abs(left)],
            ]);
            toast("Accounts downloaded");
          }}
        >
          Download the accounts
        </Btn>
      </div>
    </Card>
  );
}

function Thanks({
  trip,
  does,
  count,
}: Pick<TripProps, "trip" | "does"> & { count: number }) {
  const [text, setText] = useState(
      `Thank you all for ${trip.place}. I’d do every minute of it again, except the airport.`,
    ),
    { pending, error, run } = useAction();
  if (trip.thanks)
    return (
      <Card
        title="Your thank-you"
        action={<Status tone="good">Sent {day(trip.thanks.on)}</Status>}
      >
        <p className="text-xl leading-relaxed font-semibold tracking-tight">
          “{trip.thanks.text}”
        </p>
      </Card>
    );
  return (
    <Card
      title="Say thank you"
      note={
        LIVE
          ? "It goes to everyone who came, in the trip’s messages."
          : "It goes to everyone on the trip, with the group’s photos if you’ve added any."
      }
    >
      <TextArea
        label="Your message"
        rows={3}
        maxLength={400}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Failed>{error}</Failed>
      <div className="mt-4">
        <Btn
          busy={pending}
          disabled={!text.trim()}
          onClick={() =>
            void run(
              () => does.thank(text.trim()),
              "We couldn’t send it. Try again.",
            ).then(
              (sent) =>
                sent && toast(`Sent to ${some(count, "person", "people")}`),
            )
          }
        >
          Send it to all {count}
        </Btn>
      </div>
    </Card>
  );
}

function Reviews({ trip, does }: Pick<TripProps, "trip" | "does">) {
  const [off, setOff] = useState<string[]>([]),
    others = going(trip).filter((p) => !p.you),
    done = trip.reviews
      ? others.filter((p) => trip.reviews?.done.includes(p.id))
      : [],
    places = trip.costs.filter((x) => !off.includes(x.id)),
    { pending, error, run } = useAction(),
    ask = (ids: string[], said: string) =>
      void run(
        () => does.askReviews(ids),
        "We couldn’t ask them. Try again.",
      ).then((sent) => sent && toast(said));
  if (!trip.costs.length) return null;
  if (trip.reviews)
    return (
      <Card
        title="Reviews"
        action={
          <Status tone={done.length === others.length ? "good" : "info"}>
            {done.length} of {others.length} done
          </Status>
        }
      >
        <p className="k-soft">
          {done.length
            ? `${names(done.map((p) => p.name.split(" ")[0]))} ${done.length === 1 ? "has" : "have"} written theirs.`
            : "Nobody has written one yet."}{" "}
          {!LIVE && "We’ll remind the others once, in a week."}
        </p>
        <Failed>{error}</Failed>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Btn
            kind="soft"
            busy={pending}
            onClick={() =>
              ask(
                trip.costs.map((x) => x.id),
                "The others have been asked again",
              )
            }
          >
            Ask the others again
          </Btn>
        </div>
      </Card>
    );
  return (
    <Card
      title="Ask for reviews"
      note={
        LIVE
          ? "A few words from your group help the next one choose well. They get a notification in the app."
          : "A few words from your group help the next one choose well. Everyone gets one short link for all of these."
      }
    >
      <div className="k-opts">
        {trip.costs.map((x) => (
          <Toggle
            key={x.id}
            title={x.title}
            note={LIVE ? undefined : x.note}
            on={!off.includes(x.id)}
            onChange={(on) =>
              setOff(on ? off.filter((y) => y !== x.id) : [...off, x.id])
            }
          />
        ))}
      </div>
      <Failed>{error}</Failed>
      <div className="mt-5">
        <Btn
          busy={pending}
          disabled={!places.length}
          onClick={() =>
            ask(
              places.map((x) => x.id),
              `${some(others.length, "person has", "people have")} been asked`,
            )
          }
        >
          Ask everyone
        </Btn>
      </div>
    </Card>
  );
}

function Next({ trip, path }: Pick<TripProps, "trip" | "path">) {
  const [open, setOpen] = useState(false),
    [name, setName] = useState(trip.name),
    [kept, setKept] = useState(false),
    { pending, error, run } = useAction(),
    planned = trip.plan?.some((d) => d.plans.length);
  const template: Template = {
    id: `my-${trip.id}`,
    name: name.trim(),
    note: `From ${trip.name}`,
    img: trip.img,
    mine: true,
    each: Math.max(...trip.people.map((p) => p.share)),
    currency: trip.currency,
    people: `about ${trip.people.length} people`,
    days:
      planned || LIVE
        ? (trip.plan ?? [])
        : trip.costs.map((x) => ({ day: x.title, plans: [x.note] })),
    payments: trip.dates?.map(
      (d) =>
        `${money(d.amount, trip.currency)} ${nightsOf(d.on, trip.start) > 0 ? `${some(nightsOf(d.on, trip.start), "day")} before the trip` : "once the trip has started"}`,
    ) ?? ["The same dates before the trip as last time"],
    jobs:
      trip.jobs?.length || LIVE
        ? (trip.jobs ?? [])
        : ["Add your own checklist"],
  };
  const save = async () => {
    if (
      !(await run(
        () => saveTemplate(template),
        "We couldn’t save it. Try again.",
      ))
    )
      return;
    setKept(true);
    setOpen(false);
    toast(`${name.trim()} saved to your templates`);
  };
  return (
    <Card title="Going again?">
      <RowLink
        to={path("copy").split("?")[0]}
        title="Copy this trip"
        note="Same people and plan, new dates"
      />
      <RowLink
        title={kept ? "Saved as a template" : "Save it as a template"}
        note={
          kept
            ? "It’s with your templates now"
            : "Use the plan again with different people"
        }
        {...(kept ? { to: "/templates" } : { onClick: () => setOpen(true) })}
      />
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Save as a template"
        actions={
          <>
            <Btn
              busy={pending}
              disabled={!name.trim()}
              onClick={() => void save()}
            >
              Save the template
            </Btn>
            <Btn kind="soft" onClick={() => setOpen(false)}>
              Not now
            </Btn>
          </>
        }
      >
        <Field
          label="Name"
          value={name}
          maxLength={60}
          autoFocus
          onChange={(e) => setName(e.target.value)}
          hint="We keep the plan, payment dates and checklist. People’s names and payments stay out of it."
        />
        <Failed>{error}</Failed>
      </Sheet>
    </Card>
  );
}
