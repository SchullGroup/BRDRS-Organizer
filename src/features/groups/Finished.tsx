import { useState } from "react";
import {
  Btn,
  Card,
  Confirm,
  Field,
  Lines,
  Notice,
  Page,
  PickOne,
  RowLink,
  Sheet,
  Status,
  TextArea,
  Toggle,
} from "@/kit/kit";
import { Mascot } from "@/kit/Mascot";
import { toast } from "@/kit/toast";
import { TripGate, type TripProps } from "./Gate";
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
  today,
} from "./lib";
import { edit, saveTemplate } from "./store";

export const Finished = () => (
  <TripGate>{(p) => <Done key={p.at} {...p} />}</TripGate>
);

function Done({ trip, at, path }: TripProps) {
  const c = trip.currency,
    all = going(trip),
    others = all.filter((p) => !p.you),
    got = sum(all, (p) => p.paid),
    out = spent(trip) + trip.fee,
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
            That was you.{" "}
            {closed
              ? "The money is settled."
              : left > 0
                ? `There’s ${money(left, c)} left over to give back.`
                : `The trip cost ${money(-left, c)} more than people paid.`}
          </p>
        </div>
      </div>
      <Accounts
        {...{ trip, at, got, left, closed }}
        each={Math.floor(Math.abs(left) / all.length)}
      />
      <Thanks {...{ trip, at }} count={others.length} />
      <Reviews {...{ trip, at }} />
      <Next {...{ trip, path }} />
    </Page>
  );
}

function Accounts({
  trip,
  at,
  got,
  left,
  each,
  closed,
}: {
  trip: TripProps["trip"];
  at: string;
  got: number;
  left: number;
  each: number;
  closed: boolean;
}) {
  const c = trip.currency,
    [how, setHow] = useState<"back" | "next">("back"),
    [sure, setSure] = useState(false),
    [busy, setBusy] = useState(false);
  // TODO(backend): send each person their part, or carry the balance to the next trip's wallet.
  const go = () => {
    setBusy(true);
    setTimeout(() => {
      edit(at, () => ({ returned: true }));
      setSure(false);
      toast(
        left < 0
          ? "Everyone has been asked"
          : how === "back"
            ? `${money(each, c)} is on its way to each person`
            : "Kept for your next trip",
      );
    }, 900);
  };
  return (
    <Card
      title="Where the money went"
      action={closed ? <Status tone="good">Settled</Status> : undefined}
    >
      <Lines
        rows={[
          { label: "Everyone paid in", value: money(got, c) },
          ...trip.costs.map((x) => ({
            label: x.title,
            value: less(x.paid, c),
          })),
          { label: "BRDRS service fee", value: less(trip.fee, c) },
        ]}
        total={{
          label: left < 0 ? "Short by" : "Left over",
          value: money(Math.abs(left), c),
        }}
      />
      {!closed && left > 0 && (
        <div className="mt-6">
          <PickOne
            label="What to do with it"
            cols
            value={how}
            onPick={setHow}
            items={[
              {
                id: "back",
                title: `Give everyone ${money(each, c)}`,
                note: "Back to the card or account they paid from",
              },
              {
                id: "next",
                title: "Keep it for the next one",
                note: "It waits in the group wallet, in everyone’s name",
              },
            ]}
          />
        </div>
      )}
      {!closed && left < 0 && (
        <p className="k-soft mt-5">
          Someone covered the difference. Ask everyone for{" "}
          {money(Math.ceil(-left / going(trip).length), c)} each and it comes
          out even.
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-2.5">
        {!closed && (
          <Btn onClick={() => setSure(true)}>
            {left < 0
              ? `Ask for ${money(Math.ceil(-left / going(trip).length), c)} each`
              : how === "back"
                ? "Give it back"
                : "Keep it"}
          </Btn>
        )}
        <Btn
          kind="soft"
          onClick={() =>
            toast("The final accounts are on their way to your email")
          }
        >
          Email me the accounts
        </Btn>
      </div>
      <Confirm
        open={sure}
        onClose={() => setSure(false)}
        busy={busy}
        onConfirm={go}
        title={
          left < 0
            ? "Ask everyone for a bit more?"
            : how === "back"
              ? `Send ${money(each, c)} to each person?`
              : "Keep it for the next trip?"
        }
        action={
          left < 0 ? "Ask everyone" : how === "back" ? "Send it" : "Keep it"
        }
      >
        {left < 0
          ? "They’ll see the accounts above with the request."
          : how === "back"
            ? "Everyone sees the final accounts with it, so there are no questions later."
            : "Everyone is told how much is waiting, and can ask for their part back."}
      </Confirm>
    </Card>
  );
}

function Thanks({
  trip,
  at,
  count,
}: {
  trip: TripProps["trip"];
  at: string;
  count: number;
}) {
  const [text, setText] = useState(
      `Thank you all for ${trip.place}. I’d do every minute of it again, except the airport.`,
    ),
    [busy, setBusy] = useState(false);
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
      note="It goes to everyone on the trip, with the group’s photos if you’ve added any."
    >
      <TextArea
        label="Your message"
        rows={3}
        maxLength={400}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="mt-4">
        <Btn
          busy={busy}
          disabled={!text.trim()}
          onClick={() => {
            setBusy(true);
            setTimeout(() => {
              edit(at, () => ({ thanks: { on: today(), text: text.trim() } }));
              toast(`Sent to ${some(count, "person", "people")}`);
            }, 700);
          }}
        >
          Send it to all {count}
        </Btn>
      </div>
    </Card>
  );
}

function Reviews({ trip, at }: { trip: TripProps["trip"]; at: string }) {
  const [off, setOff] = useState<string[]>([]),
    others = going(trip).filter((p) => !p.you),
    done = trip.reviews
      ? others.filter((p) => trip.reviews?.done.includes(p.id))
      : [],
    places = trip.costs.filter((x) => !off.includes(x.id));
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
          We’ll remind the others once, in a week.
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Btn
            kind="soft"
            onClick={() => toast("The others have been asked again")}
          >
            Ask the others again
          </Btn>
        </div>
      </Card>
    );
  return (
    <Card
      title="Ask for reviews"
      note="A few words from your group help the next one choose well. Everyone gets one short link for all of these."
    >
      <div className="k-opts">
        {trip.costs.map((x) => (
          <Toggle
            key={x.id}
            title={x.title}
            note={x.note}
            on={!off.includes(x.id)}
            onChange={(on) =>
              setOff(on ? off.filter((y) => y !== x.id) : [...off, x.id])
            }
          />
        ))}
      </div>
      <div className="mt-5">
        <Btn
          disabled={!places.length}
          onClick={() => {
            edit(at, () => ({ reviews: { asked: today(), done: [] } }));
            toast(
              `${some(others.length, "person has", "people have")} been asked`,
            );
          }}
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
    [kept, setKept] = useState(false);
  const save = () => {
    saveTemplate({
      id: `my-${trip.id}`,
      name: name.trim(),
      note: `From ${trip.name}`,
      img: trip.img,
      mine: true,
      each: Math.round((trip.people[0].share * 1.27) / 50) * 50,
      people: `about ${trip.people.length} people`,
      days: trip.costs.map((x) => ({ day: x.title, plans: [x.note] })),
      payments: ["The same dates before the trip as last time"],
      jobs: ["Your checklist, without anyone’s documents"],
    });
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
            <Btn disabled={!name.trim()} onClick={save}>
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
      </Sheet>
    </Card>
  );
}
