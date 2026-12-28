import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  Avatar,
  Btn,
  Card,
  Confirm,
  Empty,
  Field,
  Lines,
  Notice,
  Outcome,
  Page,
  PickOne,
  RowLink,
  TextArea,
  Timeline,
} from "@/kit/kit";
import { toast } from "@/kit/toast";
import { NotYours, TripGate, type TripProps } from "./Gate";
import {
  addDays,
  day,
  first,
  going,
  less,
  lostEach,
  money,
  names,
  some,
  today,
  wallet,
} from "./lib";
import { edit, editPerson } from "./store";
import type { Person } from "./types";

export const RefundPick = () => (
  <TripGate>{(p) => (p.co ? <Asked {...p} /> : <Pick {...p} />)}</TripGate>
);
export const Refund = () => (
  <TripGate>{(p) => (p.co ? <Asked {...p} /> : <Find {...p} />)}</TripGate>
);
const Asked = ({ trip, path }: TripProps) => (
  <Page narrow title="Refund someone" back={{ to: path(), label: trip.name }}>
    <NotYours {...{ trip, path }} what="send refunds">
      It’s everyone’s money, so refunds stay with the main organiser.
    </NotYours>
  </Page>
);

function Pick({ trip, path }: TripProps) {
  const left = trip.people.filter((p) => p.out && !p.refund && p.paid),
    all = going(trip).filter((p) => !p.you);
  const row = (p: Person) => (
    <RowLink
      key={p.id}
      to={path(`refund/${p.id}`)}
      icon={<Avatar name={p.name} />}
      title={p.name}
      note={
        p.paid ? `${money(p.paid, trip.currency)} paid` : "Hasn’t paid anything"
      }
    />
  );
  return (
    <Page
      narrow
      title="Who’s dropping out?"
      intro="We’ll work out what they can have back before anything is sent."
      back={{ to: path("collect"), label: "Collect money" }}
    >
      {left.length > 0 && <Card title="Waiting for you">{left.map(row)}</Card>}
      {all.length ? (
        <Card title={left.length ? "Everyone else" : undefined}>
          {all.map(row)}
        </Card>
      ) : (
        <Empty title="It’s only you on this trip">
          Nobody else has joined yet, so there’s nobody to refund.
        </Empty>
      )}
    </Page>
  );
}
function Find(props: TripProps) {
  const { personId = "" } = useParams(),
    p = props.trip.people.find((x) => x.id === personId),
    [q] = useSearchParams(),
    step = q.get("step");
  if (!p || p.you)
    return (
      <Outcome
        mood="lost"
        title="We couldn’t find that person"
        actions={<Btn to={props.path("refund")}>Choose someone</Btn>}
      >
        They may already be off this trip.
      </Outcome>
    );
  if (p.refund || step === "sent" || step === "stuck")
    return (
      <Sent
        {...props}
        p={p}
        stuck={step === "stuck" || p.refund?.state === "stuck"}
      />
    );
  return <Form {...props} p={p} />;
}

type How = "fair" | "all" | "own";
type Place = "offer" | "share" | "wait";
function Form({ trip, at, path, p }: TripProps & { p: Person }) {
  const go = useNavigate(),
    c = trip.currency,
    lost = lostEach(trip),
    gone = Math.min(
      p.paid,
      lost.reduce((n, l) => n + l.amount, 0),
    ),
    fair = p.paid - gone,
    balance = wallet(trip),
    name = first(p);
  const [how, setHow] = useState<How>("fair"),
    [own, setOwn] = useState(""),
    [place, setPlace] = useState<Place>("offer"),
    [sure, setSure] = useState(false),
    [busy, setBusy] = useState(false);
  const typed = Number(own.replace(/[^\d.]/g, "")) || 0,
    back = how === "fair" ? fair : how === "all" ? p.paid : typed,
    over = back > p.paid,
    short = back > balance;
  const rest = going(trip).filter((x) => x.id !== p.id),
    gap = Math.max(0, p.share - (p.paid - Math.min(back, p.paid))),
    each = Math.ceil(gap / Math.max(1, rest.length));
  const [text, setText] = useState(
    `Hi ${name}, so sorry you can’t make it. We’ll miss you.`,
  );
  const send = () => {
    setBusy(true);
    // TODO(backend): refund to the card or account they paid from, then record how the empty place is covered.
    setTimeout(() => {
      edit(at, (t) => ({
        people: t.people.map((x) =>
          x.id === p.id
            ? {
                ...x,
                out: x.out ?? { on: today() },
                bank: undefined,
                ...(back > 0 && {
                  refund: { amount: back, on: today(), state: "sent" as const },
                }),
              }
            : place === "share" && !x.out
              ? {
                  ...x,
                  share: x.share + each,
                  dues: x.dues.map((d, i) =>
                    i === x.dues.length - 1
                      ? { ...d, amount: d.amount + each }
                      : d,
                  ),
                }
              : x,
        ),
      }));
      setSure(false);
      toast(
        back
          ? `${money(back, c)} is on its way to ${name}`
          : `${name} is off the trip`,
      );
      if (back) scrollTo({ top: 0 });
      else go(path("collect"), { replace: true });
    }, 900);
  };
  return (
    <Page
      narrow
      title={p.paid ? `Refund ${name}` : `Take ${name} off the trip`}
      intro={
        p.out?.said
          ? `“${p.out.said}”`
          : `${p.name} is still on the trip. Doing this takes them off it.`
      }
      back={{ to: path("collect"), label: "Collect money" }}
    >
      {p.paid > 0 && (
        <Card title="What they could have back">
          <Lines
            rows={[
              { label: `${name} has paid`, value: money(p.paid, c) },
              ...lost.map((l) => ({
                label: `${l.title}, can’t be returned`,
                value: less(l.amount, c),
              })),
            ]}
            total={{ label: "Not spent yet", value: money(fair, c) }}
          />
          <div className="mt-6">
            <PickOne<How>
              label="How much to send back"
              value={how}
              onPick={setHow}
              items={[
                {
                  id: "fair",
                  title: "What hasn’t been spent",
                  note: gone
                    ? "Nobody else is out of pocket"
                    : "All of it can be returned",
                  end: money(fair, c),
                },
                ...(gone
                  ? [
                      {
                        id: "all" as const,
                        title: "Everything they paid",
                        note: `The rest of you cover the ${money(gone, c)} that can’t come back`,
                        end: money(p.paid, c),
                      },
                    ]
                  : []),
                {
                  id: "own",
                  title: "Another amount",
                  note: "Something you’ve agreed between you",
                },
              ]}
            />
          </div>
          {how === "own" && (
            <div className="mt-3">
              <Field
                label="Amount to send back"
                inputMode="decimal"
                autoFocus
                value={own}
                onChange={(e) => setOwn(e.target.value)}
                error={
                  over ? `${name} only paid ${money(p.paid, c)}.` : undefined
                }
                hint="Type 0 if you’ve agreed no refund."
              />
            </div>
          )}
        </Card>
      )}
      {short && !over && (
        <Notice
          tone="bad"
          title={`There’s only ${money(balance, c)} in the group wallet`}
          actions={
            <Btn small to={path("wallet")}>
              Add money
            </Btn>
          }
        >
          The rest has been paid to the places you booked. Send less, or add
          money first.
        </Notice>
      )}

      <Card
        title={`What happens to ${name}’s place?`}
        note={`It leaves ${money(gap, c)} to cover.`}
      >
        <PickOne<Place>
          label="Their place"
          value={place}
          onPick={setPlace}
          items={[
            {
              id: "offer",
              title: "Offer it to someone else",
              note: "They’d pay the share. You can still split it later if nobody takes it.",
            },
            {
              id: "share",
              title: "Share it between everyone",
              note: `Added to the last payment for ${some(rest.length, "person", "people")}`,
              end: `${money(each, c)} each`,
            },
            {
              id: "wait",
              title: "Decide later",
              note: "Nobody’s share changes for now",
            },
          ]}
        />
      </Card>
      <Card title={`A note to ${name}`}>
        <TextArea
          label="Message"
          rows={3}
          maxLength={300}
          value={text}
          onChange={(e) => setText(e.target.value)}
          hint="Sent with the refund details. You can leave it empty."
        />
      </Card>
      <div className="flex flex-wrap gap-2.5">
        <Btn
          disabled={over || short || (how === "own" && own.trim() === "")}
          onClick={() => setSure(true)}
        >
          {back ? `Send back ${money(back, c)}` : `Take ${name} off the trip`}
        </Btn>
        <Btn kind="soft" to={path("collect")}>
          Not now
        </Btn>
      </div>
      <Confirm
        open={sure}
        onClose={() => setSure(false)}
        busy={busy}
        onConfirm={send}
        title={
          back
            ? `Send ${money(back, c)} to ${name}?`
            : `Take ${name} off the trip?`
        }
        action={back ? "Send the refund" : "Take them off"}
      >
        {back
          ? `It goes back to the card or account ${name} paid from. You can’t stop it once it’s sent.`
          : `${name} will be told, and loses their place.`}
        {place === "share" &&
          ` ${names(rest.slice(0, 2).map(first))}${rest.length > 2 ? ` and ${rest.length - 2} others` : ""} will see a new amount to pay.`}
      </Confirm>
    </Page>
  );
}

function Sent({
  trip,
  at,
  path,
  p,
  stuck,
}: TripProps & { p: Person; stuck: boolean }) {
  const [asked, setAsked] = useState(false),
    c = trip.currency,
    name = first(p),
    on = p.refund?.on ?? today(),
    amount =
      p.refund?.amount ??
      p.paid - lostEach(trip).reduce((n, l) => n + l.amount, 0);
  return (
    <Page
      narrow
      title={
        stuck
          ? `${name}’s refund didn’t go through`
          : `${name}’s refund is on its way`
      }
      back={{ to: path("collect"), label: "Collect money" }}
      actions={
        <Btn kind="soft" to={path("members")}>
          Invite someone instead
        </Btn>
      }
    >
      <Card>
        <p className="k-soft">{stuck ? "Still to send" : "Sent"}</p>
        <p className="groups-amt">{money(amount, c)}</p>
        <div className="mt-7">
          <Timeline
            items={
              stuck
                ? [
                    {
                      title: "You sent the refund",
                      note: day(on),
                      state: "done",
                    },
                    {
                      title: "Their bank turned it down",
                      note: "The card has been closed since they paid",
                      state: "now",
                    },
                    {
                      title: "The money is back in the group wallet",
                      note: "It’s safe there until they give us new details",
                    },
                  ]
                : [
                    {
                      title: "You sent the refund",
                      note: day(on),
                      state: "done",
                    },
                    {
                      title: "With their bank",
                      note: "This part takes a few working days",
                      state: "now",
                    },
                    {
                      title: `${name} has it`,
                      note: `Usually by ${day(addDays(on, 7))}`,
                    },
                  ]
            }
          />
        </div>
        {stuck && (
          <Btn
            disabled={asked}
            onClick={() => {
              setAsked(true);
              editPerson(at, p.id, () => ({}));
              toast(`${name} has been asked for new details`);
            }}
          >
            {asked ? "Asked for new details" : `Ask ${name} for new details`}
          </Btn>
        )}
      </Card>
    </Page>
  );
}
