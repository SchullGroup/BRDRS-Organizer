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
import { LIVE } from "@/config/env";
import { useAction } from "@/hooks/useAction";
import { toast } from "@/kit/toast";
import { Failed, NotYours, TripGate, type TripProps } from "./Gate";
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
import { RefundList } from "./RefundList";
import type { GroupTrip, Person } from "./types";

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
  if (p.refund && props.trip.refunds)
    return (
      <Followed
        {...props}
        p={p}
        refunds={props.trip.refunds.filter((r) => r.person === p.id)}
      />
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
function Form({ trip, path, does, p }: TripProps & { p: Person }) {
  const go = useNavigate(),
    c = trip.currency,
    lost = lostEach(trip),
    gone = Math.min(
      p.paid,
      lost.reduce((n, l) => n + l.amount, 0),
    ),
    // The deposit covers what's already gone first, so it's never taken twice.
    held = Math.max(0, Math.min(trip.keeps ?? 0, p.paid) - gone),
    fair = p.paid - gone - held,
    balance = wallet(trip) + (p.cash ?? 0),
    name = first(p);
  const [how, setHow] = useState<How>("fair"),
    [own, setOwn] = useState(""),
    [place, setPlace] = useState<Place>("offer"),
    [sure, setSure] = useState(false),
    { pending, error, run } = useAction();
  const typed = Number(own.replace(/[^\d.]/g, "")) || 0,
    back = how === "fair" ? fair : how === "all" ? p.paid : typed,
    over = back > p.paid,
    short = back > balance,
    // The wallet pays what went into it; the organiser hands back what they were given.
    byHand = Math.max(0, back - (p.paid - (p.cash ?? 0)));
  const rest = going(trip).filter((x) => x.id !== p.id && !x.exempt),
    gap = Math.max(0, p.share - (p.paid - Math.min(back, p.paid))),
    each = Math.ceil(gap / Math.max(1, rest.length));
  const [text, setText] = useState(
    `Hi ${name}, so sorry you can’t make it. We’ll miss you.`,
  );
  const send = async () => {
    const sent = await run(
      () =>
        does.refund(p.id, {
          amount: back,
          cover: place,
          each,
          note: text.trim(),
        }),
      "Nothing was sent. Try again.",
    );
    setSure(false);
    if (!sent) return;
    toast(
      // Whether it went through is on the page.
      back && !LIVE
        ? byHand < back
          ? `${money(back, c)} is on its way to ${name}`
          : `${name} is off the trip. Give them their ${money(back, c)}.`
        : `${name} is off the trip`,
    );
    if (back) scrollTo({ top: 0 });
    else go(path("collect"), { replace: true });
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
              ...(held
                ? [
                    {
                      label: gone
                        ? "The rest of their deposit, not returned"
                        : "Their deposit, not returned",
                      value: less(held, c),
                    },
                  ]
                : []),
            ]}
            total={{
              label: held ? "What can go back" : "Not spent yet",
              value: money(fair, c),
            }}
          />
          <div className="mt-6">
            <PickOne<How>
              label="How much to send back"
              value={how}
              onPick={setHow}
              items={[
                {
                  id: "fair",
                  title: held
                    ? "All but the deposit"
                    : "What hasn’t been spent",
                  note: held
                    ? "What you said when they joined"
                    : gone
                      ? "Their part of what’s already gone stays in"
                      : "All of it can be returned",
                  end: money(fair, c),
                },
                ...(gone || held
                  ? [
                      {
                        id: "all" as const,
                        title: "Everything they paid",
                        note: gone
                          ? `The rest of you cover the ${money(gone, c)} that can’t come back`
                          : "You can still give the deposit back if you want to",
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
          title={
            p.cash
              ? `Only ${money(balance, c)} is left to give back`
              : `There’s only ${money(balance, c)} in the group wallet`
          }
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
        note={`Their share still has ${money(gap, c)} missing after this refund.`}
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
              title: LIVE
                ? "Ask everyone to share it"
                : "Share it between everyone",
              note: LIVE
                ? `${some(rest.length, "person", "people")} would ${rest.length > 1 ? "each " : ""}pay a bit more, if they say yes`
                : `Added to the last payment for ${some(rest.length, "person", "people")}`,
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
      <Failed>{error}</Failed>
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
        busy={pending}
        onConfirm={() => void send()}
        title={
          back
            ? `Send ${money(back, c)} to ${name}?`
            : `Take ${name} off the trip?`
        }
        action={back ? "Send the refund" : "Take them off"}
      >
        {back
          ? byHand < back
            ? `It goes back to the card or account ${name} paid from. You can’t stop it once it’s sent.`
            : `${name} paid you by hand, so you give it back yourself.`
          : `${name} will be told, and loses their place.`}
        {byHand > 0 &&
          byHand < back &&
          ` ${money(byHand, c)} of it was paid to you by hand, so you give that part back yourself.`}
        {place === "share" &&
          ` ${names(rest.slice(0, 2).map(first))}${rest.length > 2 ? ` and ${rest.length - 2} others` : ""} will ${LIVE ? "be asked to pay a bit more" : "see a new amount to pay"}.`}
      </Confirm>
    </Page>
  );
}

/** A real refund can be in several parts, each on its own way back. */
function Followed({
  trip,
  path,
  does,
  co,
  p,
  refunds,
}: TripProps & { p: Person; refunds: NonNullable<GroupTrip["refunds"]> }) {
  return (
    <Page
      narrow
      title={
        refunds.length ? `${first(p)}’s refund` : `${first(p)} is off the trip`
      }
      intro={refunds.length ? undefined : "You agreed no refund."}
      back={{ to: path("collect"), label: "Collect money" }}
      actions={
        <Btn kind="soft" to={path("members")}>
          Invite someone instead
        </Btn>
      }
    >
      {refunds.length > 0 && (
        <Card flush>
          <RefundList {...{ trip, does, co, refunds }} />
        </Card>
      )}
    </Page>
  );
}

function Sent({
  trip,
  does,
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
              does
                .remind([
                  {
                    id: p.id,
                    text: `Hi ${name}, your refund for ${trip.name} didn’t go through. Send us new account details and we’ll try again.`,
                  },
                ])
                .then(
                  () => toast(`${name} has been asked for new details`),
                  () => {
                    setAsked(false);
                    toast("We couldn’t ask them. Try again.");
                  },
                );
            }}
          >
            {asked ? "Asked for new details" : `Ask ${name} for new details`}
          </Btn>
        )}
      </Card>
    </Page>
  );
}
