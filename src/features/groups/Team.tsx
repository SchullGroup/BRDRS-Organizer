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
import { toast } from "@/kit/toast";
import { ALL_CAN } from "./data";
import { TripGate, type TripProps } from "./Gate";
import { first, going, names } from "./lib";
import { edit, editPerson } from "./store";
import type { Can, Person } from "./types";

const CAN: Record<Can, [string, string]> = {
  invite: [
    "Invite people",
    "Send invitations and answer people who ask to join",
  ],
  plan: ["Change the plan", "Add and move plans, run votes and set rooms"],
  money: [
    "See who has paid what",
    "Without this they only see paid or not paid",
  ],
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
function TeamPage({ trip, at, path, co }: TripProps) {
  const [q] = useSearchParams(),
    [asking, setAsking] = useState(q.get("open") === "ask"),
    [gone, setGone] = useState<Person | null>(null),
    [hand, setHand] = useState(false);
  const team = trip.people.filter((p) => p.role === "co" && !p.out),
    boss = trip.people.find((p) => p.role === "organiser");
  const you = trip.people.find((p) => p.you),
    me = you?.role === "organiser" ? team[0] : you;
  if (co && me?.role !== "co")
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
        {...{ trip, at, path }}
        me={me}
        boss={boss?.name ?? "The organiser"}
      />
    );
  const flip = (p: Person, can: Can, on: boolean) => {
    editPerson(at, p.id, (x) => ({
      can: on
        ? [...(x.can ?? []), can]
        : (x.can ?? []).filter((y) => y !== can),
    }));
    toast(
      `${first(p)} ${on ? "can now" : "can’t"} ${CAN[can][0].toLowerCase()}`,
    );
  };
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
            <div key={a.contact} className="groups-asked">
              <p>
                <b>{a.contact}</b>
                <small>
                  Asked to {names(a.can.map((x) => CAN[x][0].toLowerCase()))}
                </small>
              </p>
              <span>
                <Btn
                  small
                  kind="soft"
                  onClick={() => toast(`Asked ${a.contact} again`)}
                >
                  Ask again
                </Btn>
                <Btn
                  small
                  kind="ghost"
                  onClick={() => {
                    edit(at, (t) => ({
                      asked: t.asked.filter((x) => x.contact !== a.contact),
                    }));
                    toast("Request taken back", {
                      label: "Undo",
                      run: () => edit(at, (t) => ({ asked: [...t.asked, a] })),
                    });
                  }}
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
        {...{ trip, at }}
        open={asking}
        onClose={() => setAsking(false)}
      />
      <HandSheet {...{ at, team }} open={hand} onClose={() => setHand(false)} />
      <Confirm
        open={!!gone}
        onClose={() => setGone(null)}
        title={`Remove ${gone ? first(gone) : ""} as a co-organiser?`}
        action="Remove them"
        danger
        onConfirm={() => {
          if (gone) {
            const was = gone.can;
            editPerson(at, gone.id, () => ({ role: "member", can: undefined }));
            toast(`${first(gone)} is a member again`, {
              label: "Undo",
              run: () =>
                editPerson(at, gone.id, () => ({ role: "co", can: was })),
            });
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

function AskSheet({
  trip,
  at,
  open,
  onClose,
}: {
  trip: TripProps["trip"];
  at: string;
  open: boolean;
  onClose: () => void;
}) {
  const list = going(trip).filter((p) => p.role === "member"),
    [who, setWho] = useState<string>(""),
    [mail, setMail] = useState(""),
    [role, setRole] = useState<SetId>("plan"),
    [tried, setTried] = useState(false);
  const bad = who === "else" ? !/^\S+@\S+\.\S+$/.test(mail.trim()) : !who;
  const send = () => {
    setTried(true);
    if (bad) return;
    const contact =
      who === "else"
        ? mail.trim()
        : (list.find((p) => p.id === who)?.contact ?? "");
    edit(at, (t) => ({
      asked: [
        ...t.asked.filter((x) => x.contact !== contact),
        { contact, can: [...(SETS.find((s) => s.id === role)?.can ?? [])] },
      ],
    }));
    toast(
      `We’ve asked ${who === "else" ? contact : list.find((p) => p.id === who)?.name}`,
    );
    setWho("");
    setMail("");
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
          <Btn onClick={send}>Ask them</Btn>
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
        {who === "else" && (
          <Field
            label="Their email"
            type="email"
            autoFocus
            value={mail}
            onChange={(e) => setMail(e.target.value)}
            error={tried && bad ? "Check the email address." : undefined}
          />
        )}
        <PickOne<SetId>
          label="What can they do?"
          value={role}
          onPick={setRole}
          items={SETS.map(({ id, title, note }) => ({ id, title, note }))}
        />
        <p className="k-soft text-[15px]">
          You can change this for each person later.
        </p>
      </div>
    </Sheet>
  );
}

function HandSheet({
  at,
  team,
  open,
  onClose,
}: {
  at: string;
  team: Person[];
  open: boolean;
  onClose: () => void;
}) {
  const [to, setTo] = useState<string | null>(null),
    p = team.find((x) => x.id === to);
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
            onClick={() => {
              if (!p) return;
              edit(at, (t) => ({
                people: t.people.map((x) =>
                  x.id === p.id
                    ? { ...x, role: "organiser" as const, can: undefined }
                    : x.role === "organiser"
                      ? { ...x, role: "co" as const, can: ALL_CAN }
                      : x,
                ),
              }));
              toast(`${first(p)} is the main organiser now`);
              onClose();
            }}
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
    </Sheet>
  );
}

/** What a co-organiser sees of this page: what they've been trusted with, and a way out. */
function Helper({
  trip,
  at,
  path,
  me,
  boss,
}: Omit<TripProps, "show" | "co"> & { me: Person; boss: string }) {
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
            <Btn
              small
              kind="soft"
              onClick={() => toast(`${boss} has been asked`)}
            >
              Ask {boss.split(" ")[0]}
            </Btn>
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
          editPerson(at, me.id, () => ({ role: "member", can: undefined }));
          setSure(false);
        }}
      >
        You keep your place on the trip and everything you’ve paid.
      </Confirm>
    </Page>
  );
}
