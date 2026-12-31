import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Avatar,
  Btn,
  Card,
  Confirm,
  Empty,
  Field,
  Notice,
  Outcome,
  Page,
  PickOne,
  RowLink,
  Sheet,
  Status,
  Toggle,
} from "@/kit/kit";
import { LIVE } from "@/config/env";
import { useAction } from "@/hooks/useAction";
import { toast } from "@/kit/toast";
import { errorMessage } from "@/services/api/client";
import { showMistake } from "@/lib/showMistake";
import { ALL_CAN } from "./data";
import { Failed, TripGate, type TripProps } from "./Gate";
import { first, going, names } from "./lib";
import type { Can, Person } from "./types";

const CAN: Record<Can, [string, string]> = {
  invite: [
    "Invite people",
    "Send invitations and answer people who ask to join",
  ],
  plan: ["Change the plan", "Add and move plans, run votes and set rooms"],
  money: LIVE
    ? [
        "Look after the money",
        "See what everyone pays and record payments. Without this they only see who has paid. Trip settings has a switch for changing the amounts too",
      ]
    : ["See who has paid what", "Without this they only see paid or not paid"],
  remind: [
    "Send payment reminders",
    "Each one goes out in the name of whoever sends it",
  ],
  bookings: ["Pay for bookings", "Spend from the group wallet"],
};
const SETS = [
  {
    id: "plan",
    title: "Help with the plan",
    note: "Invite people and change plans",
    can: ["invite", "plan"],
  },
  {
    id: "money",
    title: "Help with the money",
    note: "See payments and send reminders",
    can: ["money", "remind"],
  },
  {
    id: "all",
    title: "Help with everything",
    note: "All of that, and paying for bookings",
    can: ALL_CAN,
  },
] as const satisfies readonly {
  id: string;
  title: string;
  note: string;
  can: readonly Can[];
}[];
type SetId = (typeof SETS)[number]["id"];

export const Team = () => (
  <TripGate>{(p) => <TeamPage key={p.at} {...p} />}</TripGate>
);
/** Says how it went, for buttons that act straight away. */
const say = (doing: Promise<unknown>, done: () => void, failed: string) =>
  void doing.then(done, (error: unknown) => toast(errorMessage(error, failed)));

function TeamPage({ trip, path, co, does }: TripProps) {
  const [q] = useSearchParams(),
    [asking, setAsking] = useState(q.get("open") === "ask"),
    [gone, setGone] = useState<Person | null>(null),
    [hand, setHand] = useState(false),
    [stopped, setStopped] = useState(false);
  const team = trip.people.filter((p) => p.role === "co" && !p.out),
    boss = trip.people.find((p) => p.role === "organiser");
  const you = trip.people.find((p) => p.you),
    me = you?.role === "organiser" ? team[0] : you;
  if (stopped || (co && me?.role !== "co"))
    return (
      <Outcome
        mood="hello"
        title="You’ve stopped helping"
        actions={<Btn to="/trips">See my trips</Btn>}
      >
        {boss?.name} has been told. You keep your place on {trip.name} and
        everything you’ve paid.
      </Outcome>
    );
  if (co && me)
    return (
      <Helper
        {...{ trip, path, does }}
        me={me}
        boss={boss?.name ?? "The organiser"}
        onStopped={() => {
          setStopped(true);
          toast("You’ve stopped helping");
        }}
      />
    );
  const flip = (p: Person, can: Can, on: boolean) =>
    say(
      does.allow(
        p.id,
        on ? [...(p.can ?? []), can] : (p.can ?? []).filter((y) => y !== can),
      ),
      () =>
        toast(
          `${first(p)} ${on ? "can now" : "can’t"} ${CAN[can][0].toLowerCase()}`,
        ),
      "We couldn’t change that. Try again.",
    );
  return (
    <Page
      title="Co-organisers"
      intro="People who help you run this trip. You choose what each of them can do."
      back={{ to: path(), label: trip.name }}
      actions={
        team.length || trip.asked.length ? (
          <Btn onClick={() => setAsking(true)}>Ask someone to help</Btn>
        ) : undefined
      }
    >
      {!team.length && !trip.asked.length && (
        <Empty
          mood="hello"
          title="You’re running this one alone"
          actions={
            <Btn onClick={() => setAsking(true)}>Ask someone to help</Btn>
          }
        >
          Most groups have one person good at plans and one person good at
          money. Ask yours.
        </Empty>
      )}
      {trip.asked.length > 0 && (
        <Card title="Waiting for an answer">
          {trip.asked.map((a) => (
            <div key={a.id ?? a.contact} className="groups-asked">
              <p>
                <b>{a.name ?? a.contact}</b>
                <small>
                  Asked to {names(a.can.map((x) => CAN[x][0].toLowerCase()))}
                </small>
              </p>
              <span>
                <Btn
                  small
                  kind="soft"
                  onClick={() =>
                    say(
                      does.askAgain(a.id ?? a.contact),
                      () => toast(`Asked ${a.name ?? a.contact} again`),
                      "We couldn’t ask them again. Try again.",
                    )
                  }
                >
                  Ask again
                </Btn>
                <Btn
                  small
                  kind="ghost"
                  onClick={() =>
                    say(
                      does.takeBack(a.id ?? a.contact),
                      () => toast("Request taken back"),
                      "We couldn’t take it back. Try again.",
                    )
                  }
                >
                  Take it back
                </Btn>
              </span>
            </div>
          ))}
        </Card>
      )}
      {team.map((p) => (
        <Card
          key={p.id}
          title={
            <span className="flex items-center gap-3">
              <Avatar name={p.name} />
              {p.name}
            </span>
          }
          action={
            <Btn small kind="soft" onClick={() => setGone(p)}>
              Remove
            </Btn>
          }
        >
          <div className="k-opts">
            {ALL_CAN.map((can) => (
              <Toggle
                key={can}
                title={CAN[can][0]}
                note={CAN[can][1]}
                on={!!p.can?.includes(can)}
                onChange={(on) => flip(p, can, on)}
              />
            ))}
          </div>
        </Card>
      ))}
      <Card
        title="Only you can do these"
        note="They affect everyone’s money, so they stay with the main organiser."
      >
        <RowLink
          title="Refund someone"
          note="When a person drops out"
          to={path("refund")}
        />
        <RowLink
          title="Cancel the trip"
          note="And send everyone’s money back"
          to={path("cancel")}
        />
        <RowLink
          title="Hand the trip over"
          note={
            team.length
              ? "Make a co-organiser the main organiser"
              : "Add a co-organiser first"
          }
          onClick={team.length ? () => setHand(true) : undefined}
        />
      </Card>
      <AskSheet
        {...{ trip, does }}
        open={asking}
        onClose={() => setAsking(false)}
      />
      <HandSheet
        {...{ does, team }}
        open={hand}
        onClose={() => setHand(false)}
      />
      <Confirm
        open={!!gone}
        onClose={() => setGone(null)}
        title={`Remove ${gone ? first(gone) : ""} as a co-organiser?`}
        action="Remove them"
        danger
        onConfirm={() => {
          if (gone) {
            const who = gone,
              was = gone.can ?? [];
            say(
              does.demote(who.id),
              () =>
                toast(`${first(who)} is a member again`, {
                  label: "Undo",
                  run: () =>
                    say(
                      does.promote(who.id, was),
                      () => toast(`${first(who)} is a co-organiser again`),
                      "We couldn’t undo that. Add them again.",
                    ),
                }),
              "We couldn’t remove them. Try again.",
            );
          }
          setGone(null);
        }}
      >
        They stay on the trip as a member, and keep their place and what they’ve
        paid.
      </Confirm>
    </Page>
  );
}

const EMAIL = /^\S+@\S+\.\S+$/,
  PHONE = /^\+\d[\d ]{7,17}$/;
function AskSheet({
  trip,
  does,
  open,
  onClose,
}: Pick<TripProps, "trip" | "does"> & { open: boolean; onClose: () => void }) {
  const waiting = new Set(trip.asked.map((a) => a.id)),
    list = going(trip).filter((p) => p.role === "member" && !waiting.has(p.id)),
    [who, setWho] = useState<string>(""),
    [name, setName] = useState(""),
    [contact, setContact] = useState(""),
    [role, setRole] = useState<SetId>("plan"),
    [tried, setTried] = useState(false),
    { pending, error, run } = useAction();
  const other = who === "else",
    noName = other && name.trim().length < 2,
    noWay = other && !EMAIL.test(contact.trim()) && !PHONE.test(contact.trim()),
    bad = !who || noName || noWay,
    picked = list.find((p) => p.id === who);
  const send = async () => {
    setTried(true);
    showMistake();
    if (bad) return;
    const can: Can[] = [...(SETS.find((s) => s.id === role)?.can ?? [])],
      them = {
        name: name.trim(),
        contact: contact.trim().replace(/ /g, ""),
        can,
      };
    const done = await run(
      () => (picked ? does.promote(picked.id, can) : does.invite(them)),
      "We couldn’t add them. If they’re on the trip already, pick their name above.",
    );
    if (!done) return;
    toast(
      picked
        ? `${first(picked)} is a co-organiser now`
        : `We’ve asked ${them.name}`,
    );
    setWho("");
    setName("");
    setContact("");
    setTried(false);
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Who could help?"
      actions={
        <>
          <Btn busy={pending} onClick={() => void send()}>
            {picked ? `Make ${first(picked)} a co-organiser` : "Ask them"}
          </Btn>
          <Btn kind="soft" onClick={onClose}>
            Not now
          </Btn>
        </>
      }
    >
      <div className="k-form">
        <div
          className="groups-chips"
          role="group"
          aria-label="People on this trip"
        >
          {list.map((p) => (
            <button
              key={p.id}
              type="button"
              className="k-pill"
              aria-pressed={who === p.id}
              onClick={() => setWho(p.id)}
            >
              {p.name}
            </button>
          ))}
          <button
            type="button"
            className="k-pill"
            aria-pressed={who === "else"}
            onClick={() => setWho("else")}
          >
            Someone else
          </button>
        </div>
        {tried && !who && (
          <p role="alert" className="text-[15px] font-semibold text-(--bad)">
            Choose who to ask.
          </p>
        )}
        {other && (
          <>
            <Field
              label="Their name"
              autoFocus
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={tried && noName ? "Type their name." : undefined}
            />
            <Field
              label="Their email or phone number"
              value={contact}
              autoCapitalize="none"
              onChange={(e) => setContact(e.target.value)}
              hint="Start a phone number with its country code, like +44"
              error={
                tried && noWay
                  ? "Check the email address or phone number."
                  : undefined
              }
            />
          </>
        )}
        <PickOne<SetId>
          label="What can they do?"
          value={role}
          onPick={setRole}
          items={SETS.map(({ id, title, note }) => ({ id, title, note }))}
        />
        <p className="k-soft text-[15px]">
          {other
            ? "They join the trip too, once they say yes. "
            : "They’ll be told straight away. "}
          You can change what each person can do later.
        </p>
        <Failed>{error}</Failed>
      </div>
    </Sheet>
  );
}

function HandSheet({
  does,
  team,
  open,
  onClose,
}: {
  does: TripProps["does"];
  team: Person[];
  open: boolean;
  onClose: () => void;
}) {
  const [to, setTo] = useState<string | null>(null),
    p = team.find((x) => x.id === to),
    { pending, error, run } = useAction();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Hand the trip over"
      actions={
        <>
          <Btn
            kind="danger"
            disabled={!p}
            busy={pending}
            onClick={() =>
              p &&
              void run(
                () => does.handOver(p.id),
                "You’re still the main organiser. Try again.",
              ).then((done) => {
                if (!done) return;
                toast(`${first(p)} is the main organiser now`);
                onClose();
              })
            }
          >
            {p ? `Make ${first(p)} the organiser` : "Choose someone"}
          </Btn>
          <Btn kind="soft" onClick={onClose}>
            Not now
          </Btn>
        </>
      }
    >
      <PickOne
        label="New organiser"
        value={to}
        onPick={setTo}
        items={team.map((x) => ({
          id: x.id,
          title: x.name,
          note: "Co-organiser",
        }))}
      />
      <p className="k-soft mt-4">
        They’ll control the money and can cancel the trip. You’ll stay on as a
        co-organiser, and only they can hand it back.
      </p>
      <Failed>{error}</Failed>
    </Sheet>
  );
}

/** What a co-organiser sees of this page: what they've been trusted with, and a way out. */
function Helper({
  trip,
  path,
  does,
  me,
  boss,
  onStopped,
}: Pick<TripProps, "trip" | "path" | "does"> & {
  me: Person;
  boss: string;
  onStopped: () => void;
}) {
  const [sure, setSure] = useState(false),
    yes = ALL_CAN.filter((c) => me.can?.includes(c)),
    no = ALL_CAN.filter((c) => !me.can?.includes(c));
  const list = (cans: Can[], on: boolean) =>
    cans.map((c) => (
      <RowLink
        key={c}
        title={CAN[c][0]}
        note={CAN[c][1]}
        end={
          <Status tone={on ? "good" : "plain"}>{on ? "Yes" : "Not yet"}</Status>
        }
      />
    ));
  return (
    <Page
      narrow
      title={`You’re helping run ${trip.name}`}
      intro={`${boss} is the main organiser and chooses what you can do.`}
      back={{ to: path(), label: trip.name }}
    >
      <Card title="What you can do">
        {list(yes, true)}
        {list(no, false)}
      </Card>
      {no.length > 0 && (
        <Notice
          title="Need to do more?"
          actions={
            LIVE ? (
              <Btn small kind="soft" to={path("messages")}>
                Message {boss.split(" ")[0]}
              </Btn>
            ) : (
              <Btn
                small
                kind="soft"
                onClick={() => toast(`${boss} has been asked`)}
              >
                Ask {boss.split(" ")[0]}
              </Btn>
            )
          }
        >
          They can switch things on for you any time.
        </Notice>
      )}
      <div>
        <Btn kind="soft" onClick={() => setSure(true)}>
          Stop helping
        </Btn>
      </div>
      <Confirm
        open={sure}
        onClose={() => setSure(false)}
        title="Stop helping run this trip?"
        action="Stop helping"
        onConfirm={() => {
          say(
            does.stop(me.id),
            onStopped,
            `We couldn’t do that. Ask ${boss.split(" ")[0]} to remove you.`,
          );
          setSure(false);
        }}
      >
        You keep your place on the trip and everything you’ve paid.
      </Confirm>
    </Page>
  );
}
