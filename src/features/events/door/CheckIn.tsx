import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, X } from "lucide-react";
import { BarList, LineChart } from "@/kit/charts";
import {
  Btn,
  Card,
  Confirm,
  Field,
  Page,
  Pills,
  RowLink,
  Select,
  Sheet,
  Status,
  Toggle,
  type Tone,
} from "@/kit/kit";
import { downloadCsv } from "@/lib/csv";
import { toast } from "@/kit/toast";
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import {
  clock,
  copy,
  countdown,
  day as dayName,
  eventDays,
  many,
  newId,
  num,
  pct,
  TODAY,
  useTitle,
} from "../lib";
import { Head, Meter } from "../parts/bits";
import { useEv } from "../parts/useEv";
import {
  arrivals,
  doorDay,
  expected,
  guestName,
  inside,
  isOver,
  tierName,
} from "../stats";
import { edit } from "../store";
import type { DoorHand, ScanPin } from "../types";
import { moment, pinState } from "./pins";
import { MakePin, PinSheet } from "./ScannerPins";
import { SpotOptions } from "./SpotOptions";
import {
  EVERY_GATE,
  sessions as sessionsOf,
  spotName,
  stands as standsOf,
  visits,
  type Spot,
} from "./spots";

const STATE: Record<DoorHand["state"], { tone: Tone; name: string }> = {
  invited: { tone: "warn", name: "Not answered" },
  ready: { tone: "good", name: "Ready" },
  scanning: { tone: "info", name: "Scanning now" },
  removed: { tone: "plain", name: "Removed" },
};

/** Who went to which session, and how many called at each stand. */
function Visits({ day }: { day: string }) {
  const e = useEv();
  const [all, setAll] = useState(false);
  const rooms = sessionsOf(e, day);
  const booths = standsOf(e).sort((a, b) => visits(e, b) - visits(e, a));
  if (!rooms.length && !booths.length) return null;
  const row = (s: Spot) => {
    const n = visits(e, s);
    return (
      <RowLink
        key={s.id}
        {...(!isOver(e) && {
          to: eventPath(e.id, `scan?gate=${encodeURIComponent(s.id)}`),
        })}
        title={s.name}
        note={s.note}
        end={
          <span className={n ? "font-bold tabular-nums" : "k-soft"}>
            {n
              ? s.kind === "session"
                ? `${num(n)} in`
                : many(n, "visit")
              : "None yet"}
          </span>
        }
      />
    );
  };
  const any = [...sessionsOf(e), ...booths].filter((s) => visits(e, s));
  const save = () => {
    downloadCsv(`${e.id}-sessions-and-stands.csv`, [
      ["Where", "Type", "Day", "Time", "Name", "Email", "Ticket", "Code"],
      ...any.flatMap((s) =>
        Object.entries(e.went[s.id]).map(([code, at]) => {
          const g = e.guests.find((x) => x.code === code);
          return [
            s.name,
            s.kind === "session" ? "Session" : "Stand",
            s.day ?? "",
            at,
            g?.name ?? "",
            g?.email ?? "",
            g ? tierName(e, g.tier) : "",
            code,
          ];
        }),
      ),
    ]);
    toast("Sessions and stands exported");
  };
  return (
    <section className="ev-gap">
      <Head
        title={
          rooms.length && booths.length
            ? "Sessions and stands"
            : rooms.length
              ? "Sessions"
              : "Stands"
        }
        note="Scan badges at the door of a session or at a stand to see how busy each one was. It’s separate from letting people in."
        action={
          any.length > 0 && (
            <Btn small kind="soft" onClick={save}>
              Export
            </Btn>
          )
        }
      />
      <div className="ev-two">
        {rooms.length > 0 && (
          <Card title="Sessions" flush>
            <div className="px-3 pb-3">{rooms.map(row)}</div>
          </Card>
        )}
        {booths.length > 0 && (
          <Card title="Stands" flush>
            <div className="px-3 pb-3">
              {(all ? booths : booths.slice(0, 6)).map(row)}
            </div>
            {!all && booths.length > 6 && (
              <div className="k-more">
                <span>6 of {num(booths.length)}</span>
                <Btn small kind="soft" onClick={() => setAll(true)}>
                  Show all
                </Btn>
              </div>
            )}
          </Card>
        )}
      </div>
    </section>
  );
}

function InviteSheet({ onClose }: { onClose: () => void }) {
  const e = useEv();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gate, setGate] = useState(e.gates[0] ?? "");
  const [tried, setTried] = useState(false);
  const bad = {
    name: !name.trim() ? "Who are you inviting?" : undefined,
    phone:
      phone.replace(/\D/g, "").length < 7
        ? "Enter their mobile number, with the country code"
        : undefined,
  };
  const send = () => {
    setTried(true);
    showMistake();
    if (bad.name || bad.phone) return;
    edit(e.id, (x) => ({
      door: [
        ...x.door,
        {
          id: newId(),
          name: name.trim(),
          phone: phone.trim(),
          gate,
          state: "invited",
          scans: 0,
        },
      ],
    }));
    toast(`Invite sent to ${name.trim()}`);
    onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Invite door staff"
      actions={<Btn onClick={send}>Send invite</Btn>}
    >
      <div className="k-form gap-5!">
        <p className="k-soft leading-relaxed">
          They get a text with a link that opens the scanner on their own phone.
          They see names and tickets for this event, and nothing about money.
        </p>
        <Field
          label="Name"
          value={name}
          onChange={(x) => setName(x.target.value)}
          error={tried ? bad.name : undefined}
          autoComplete="off"
        />
        <Field
          label="Mobile number"
          type="tel"
          value={phone}
          onChange={(x) => setPhone(x.target.value)}
          error={tried ? bad.phone : undefined}
          placeholder="+1 868 555 0100"
          autoComplete="off"
        />
        <Select
          label="Where they’ll scan"
          value={gate}
          onChange={(x) => setGate(x.target.value)}
          hint="They can switch on the night"
        >
          <SpotOptions />
        </Select>
      </div>
    </Sheet>
  );
}

const hasPin = (d: DoorHand): d is DoorHand & { pin: ScanPin } => !!d.pin;
/** What to say beside a PIN: how many are on it, or why nobody can be. */
function PinStatus({ hand }: { hand: DoorHand & { pin: ScanPin } }) {
  const state = pinState(hand);
  const n = hand.pin.phones.length;
  if (state === "over") return <Status>Ran out</Status>;
  if (state === "early")
    return <Status>{`Starts ${moment(hand.pin.from ?? "")}`}</Status>;
  return n ? (
    <Status tone="info">{`${num(n)} using it`}</Status>
  ) : (
    <Status>Not used yet</Status>
  );
}

function Door({ onAdd }: { onAdd: (way: "link" | "pin") => void }) {
  const e = useEv();
  const [open, setOpen] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const team = e.door.filter((d) => d.state !== "removed");
  const hand = team.find((d) => d.id === open);
  const link = `${location.origin}${eventPath(e.id, `door?for=${open}`)}`;
  return (
    <Card
      title="Door staff"
      action={
        !isOver(e) && (
          <div className="dr-ways">
            <Btn small kind="soft" onClick={() => onAdd("link")}>
              Text a link
            </Btn>
            <Btn small kind="soft" onClick={() => onAdd("pin")}>
              Make a PIN
            </Btn>
          </div>
        )
      }
      flush={team.length > 0}
    >
      {team.length ? (
        <div className="px-3 pb-3">
          {team.map((d) => (
            <RowLink
              key={d.id}
              onClick={() => setOpen(d.id)}
              title={d.name}
              note={`${d.gate === EVERY_GATE ? "PIN for every gate" : `${d.pin ? "PIN for " : ""}${spotName(e, d.gate)}`}${d.scans ? `, ${many(d.scans, "scan")}` : ""}`}
              end={
                hasPin(d) ? (
                  <PinStatus hand={d} />
                ) : (
                  <Status tone={STATE[d.state].tone}>
                    {STATE[d.state].name}
                  </Status>
                )
              }
            />
          ))}
        </div>
      ) : (
        <p className="k-soft leading-relaxed">
          {isOver(e)
            ? "Nobody was invited to scan at this one."
            : "Nobody yet. You can scan on your own phone, text someone a link, or make a PIN to read out at the gate."}
        </p>
      )}
      {hand && hasPin(hand) && (
        <PinSheet hand={hand} onClose={() => setOpen(null)} />
      )}
      <Sheet
        open={!!hand && !hand.pin}
        onClose={() => {
          setOpen(null);
          setAsking(false);
        }}
        title={hand?.name ?? ""}
        actions={
          hand && (
            <>
              <Btn
                onClick={() => {
                  void copy(link).then((ok) =>
                    toast(
                      ok
                        ? "Link copied"
                        : "Couldn’t copy. Send the invite again instead",
                    ),
                  );
                }}
              >
                Copy their link
              </Btn>
              {hand.state === "invited" && (
                <Btn
                  kind="soft"
                  onClick={() => {
                    toast(`Invite sent again to ${hand.name}`);
                    setOpen(null);
                  }}
                >
                  Send invite again
                </Btn>
              )}
              <Btn kind="ghost" onClick={() => setAsking(true)}>
                Remove
              </Btn>
            </>
          )
        }
      >
        {hand && (
          <div className="k-form gap-5!">
            <p className="k-soft">{hand.phone}</p>
            <Select
              label="Where they’ll scan"
              value={hand.gate}
              onChange={(x) =>
                edit(e.id, (o) => ({
                  door: o.door.map((d) =>
                    d.id === hand.id ? { ...d, gate: x.target.value } : d,
                  ),
                }))
              }
            >
              <SpotOptions />
            </Select>
          </div>
        )}
        <Confirm
          open={asking}
          onClose={() => setAsking(false)}
          title={`Remove ${hand?.name}?`}
          action="Remove"
          danger
          onConfirm={() => {
            edit(e.id, (o) => ({
              door: o.door.map((d) =>
                d.id === hand?.id ? { ...d, state: "removed" } : d,
              ),
            }));
            toast(`${hand?.name} can’t scan any more`);
            setAsking(false);
            setOpen(null);
          }}
        >
          Their scanner stops working straight away. People they’ve already let
          in stay checked in.
        </Confirm>
      </Sheet>
    </Card>
  );
}

function Gates() {
  const e = useEv();
  const [name, setName] = useState("");
  const add = () => {
    const g = name.trim();
    if (!g) return;
    if (e.gates.some((x) => x.toLowerCase() === g.toLowerCase()))
      return toast(`You already have ${g}`);
    edit(e.id, { gates: [...e.gates, g] });
    setName("");
  };
  return (
    <Card title="Gates" note="Name them the way your team says them.">
      <ul className="ev-tags">
        {e.gates.map((g) => (
          <li key={g}>
            {g}
            {e.gates.length > 1 && (
              <button
                type="button"
                aria-label={`Remove ${g}`}
                onClick={() => {
                  if (e.door.some((d) => d.gate === g && d.state !== "removed"))
                    return toast(`Move the staff off ${g} first`);
                  edit(e.id, { gates: e.gates.filter((x) => x !== g) });
                }}
              >
                <X aria-hidden />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="ev-addline one mt-4"
        onSubmit={(x) => {
          x.preventDefault();
          add();
        }}
      >
        <Field
          label="Add a gate"
          value={name}
          onChange={(x) => setName(x.target.value)}
          placeholder="VIP gate"
          autoComplete="off"
        />
        <button type="submit" className="k-x" aria-label="Add gate">
          <Plus aria-hidden />
        </button>
      </form>
    </Card>
  );
}

export function CheckIn() {
  const e = useEv();
  useTitle(`Check-in, ${e.name}`);
  const [params, setParams] = useSearchParams();
  const adding = params.get("new");
  const add = (way: "link" | "pin") =>
    setParams({ new: way === "pin" ? "pin" : "1" }, { replace: true });
  const close = () => setParams({}, { replace: true });
  const days = eventDays(e);
  const [day, setDay] = useState(() =>
    isOver(e) && days.length ? days[0] : doorDay(e),
  );
  const here = inside(e, day);
  const due = expected(e, day).length;
  const flow = arrivals(e, day);
  const started = here.length > 0;
  const now = day === TODAY && !isOver(e);
  const doors = e.start?.slice(11, 16);
  const gates = e.gates
    .map((g) => ({
      name: g,
      value: here.filter((x) => x.in[day].gate === g).length,
    }))
    .filter((g) => g.value);
  const latest = [...here]
    .sort((a, b) => b.in[day].at.localeCompare(a.in[day].at))
    .slice(0, 7);
  const busiest = flow.values.indexOf(Math.max(...flow.values));

  return (
    <Page
      title="Check-in"
      actions={
        !isOver(e) && (
          <Btn to={eventPath(e.id, "scan")}>
            {now ? "Open the scanner" : "Try the scanner"}
          </Btn>
        )
      }
    >
      {days.length > 1 && (
        <Pills
          label="Day"
          value={day}
          onPick={setDay}
          items={days.map((d) => ({ id: d, name: dayName(d) }))}
        />
      )}
      {started ? (
        <>
          <div className="ev-inside">
            <p>
              <b>{num(here.length)}</b>
              <span>
                {isOver(e)
                  ? `came, out of ${num(due)}`
                  : `inside, out of ${num(due)}`}
              </span>
            </p>
            <Meter
              value={here.length}
              max={due}
              label={`${pct(here.length, due)}% are in`}
            />
            <p className="small">
              <span>
                {isOver(e)
                  ? `${many(due - here.length, "person", "people")} didn’t come`
                  : `${num(due - here.length)} still to come`}
              </span>
              <span>{pct(here.length, due)}%</span>
            </p>
          </div>
          <div className="ev-two">
            <div className="ev-gap">
              <Card
                title="Arrivals"
                note={
                  busiest >= 0 &&
                  `Busiest from ${clock(flow.times[busiest].padStart(5, "0"))}, with ${num(flow.values[busiest])} people in half an hour`
                }
              >
                <LineChart
                  label={`People coming in through ${dayName(day)}`}
                  days={flow.times.map((t) => clock(t.padStart(5, "0")))}
                  series={[{ name: "People", values: flow.values }]}
                />
              </Card>
              <Door onAdd={add} />
            </div>
            <div className="ev-gap">
              {gates.length > 1 && (
                <Card title="By gate">
                  <BarList label="People by gate" items={gates} />
                </Card>
              )}
              <Card title={now ? "Just came in" : "Last to arrive"} flush>
                <div className="px-3 pb-3">
                  {latest.map((g) => (
                    <RowLink
                      key={g.code}
                      to={eventPath(e.id, `attendees?ticket=${g.code}`)}
                      title={guestName(g)}
                      note={`${tierName(e, g.tier)}, ${g.in[day].gate}`}
                      end={
                        <span className="k-soft tabular-nums">
                          {clock(g.in[day].at)}
                        </span>
                      }
                    />
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="ev-inside">
            <p>
              <b>{num(due)}</b>
              <span>
                {due ? "people with a ticket" : "Nobody has a ticket yet"}
              </span>
            </p>
            <p className="small">
              <span>
                {e.status === "cancelled"
                  ? "This event was cancelled, so no tickets work at the door."
                  : e.status === "postponed"
                    ? "Waiting for a new date. Everyone’s ticket carries over to it."
                    : e.start
                      ? `Doors open ${dayName(day)}${doors && day === days[0] ? `, ${clock(doors)}` : ""}. ${countdown(day)}.`
                      : "Set your dates and the door list fills in."}
              </span>
            </p>
          </div>
          <div className="ev-two">
            <Door onAdd={add} />
            <Gates />
          </div>
          <Head title="How the door works" />
          <ol className="ev-how">
            <li>
              <b>Invite</b>
              <span>
                Text someone a link, or give them a PIN to type in. No app to
                install.
              </span>
            </li>
            <li>
              <b>Practise</b>
              <span>
                The scanner has practice tickets, so everyone can see each
                answer before the day.
              </span>
            </li>
            <li>
              <b>Scan</b>
              <span>
                It works without signal. Scans are sent when the phone is back
                online.
              </span>
            </li>
          </ol>
        </>
      )}
      <Visits day={day} />
      <div className="grid max-w-2xl gap-3">
        <Toggle
          title="Email me a summary when it’s over"
          note="Who came, who didn’t, and how each gate did"
          on={e.tell.summary}
          onChange={(summary) => {
            edit(e.id, { tell: { ...e.tell, summary } });
            toast(summary ? "We’ll email you the summary" : "No summary email");
          }}
        />
      </div>
      {started && !isOver(e) && e.gates.length > 1 && <Gates />}
      {adding === "pin" ? (
        <MakePin onClose={close} />
      ) : (
        adding !== null && <InviteSheet onClose={close} />
      )}
    </Page>
  );
}
