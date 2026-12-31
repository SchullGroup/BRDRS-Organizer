import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, X } from "lucide-react";
import { BarList, LineChart } from "@/kit/charts";
import {
  Btn,
  Card,
  Confirm,
  Field,
  Loading,
  Notice,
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
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import { api } from "@/services/api/client";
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
  useTitle,
} from "../lib";
import { tap, useSaving } from "../live/saving";
import { Head, Meter } from "../parts/bits";
import { useEv } from "../parts/useEv";
import { doorDay, isOver, tierName } from "../stats";
import { save as saveEvent } from "../store";
import type { DoorHand, ScanPin } from "../types";
import { useDesk, type ChangeDoor, type Desk } from "./desk";
import { Find } from "./Find";
import type { Row } from "./liveDoor";
import { moment, pinState, rightNow, spaced } from "./pins";
import { MakePin, Once, PinSheet } from "./ScannerPins";
import { SpotOptions } from "./SpotOptions";
import {
  EVERY_GATE,
  sessions as sessionsOf,
  spotName,
  stands as standsOf,
  type Spot,
} from "./spots";

const STATE: Record<DoorHand["state"], { tone: Tone; name: string }> = {
  invited: { tone: "warn", name: "Not answered" },
  ready: { tone: "good", name: "Ready" },
  scanning: { tone: "info", name: "Scanning now" },
  removed: { tone: "plain", name: "Removed" },
};

async function everyone(id: string) {
  const all: Row[] = [];
  let after = "";
  do {
    const page = await api.get<{ tickets: Row[]; next: string | null }>(
      `/organiser/events/${id}/door/list`,
      { query: { after } },
    );
    all.push(...page.tickets);
    after = page.next ?? "";
  } while (after);
  return all;
}

/** Who went to which session, and how many called at each stand. */
function Visits({ day, count }: { day: string; count: Desk["visits"] }) {
  const e = useEv();
  const [all, setAll] = useState(false);
  const rooms = sessionsOf(e, day);
  const booths = standsOf(e).sort((a, b) => count(b.id) - count(a.id));
  if (!rooms.length && !booths.length) return null;
  const row = (s: Spot) => {
    const n = count(s.id);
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
  const any = [...sessionsOf(e), ...booths].filter((s) => count(s.id));
  const head = (s: Spot) => [
    s.name,
    s.kind === "session" ? "Session" : "Stand",
    s.day ?? "",
  ];
  const saveReal = () =>
    tap(async () => {
      const people = await everyone(e.id);
      downloadCsv(`${e.name}, sessions and stands.csv`, [
        ["Where", "Type", "Day", "Time", "Name", "Ticket"],
        ...any.flatMap((s) =>
          people
            .filter((p) => p.went[s.id])
            .map((p) => [...head(s), p.went[s.id], p.name ?? "", p.tier ?? ""]),
        ),
      ]);
    }, "Sessions and stands exported");
  const save = () => {
    downloadCsv(`${e.id}-sessions-and-stands.csv`, [
      ["Where", "Type", "Day", "Time", "Name", "Email", "Ticket", "Code"],
      ...any.flatMap((s) =>
        Object.entries(e.went[s.id]).map(([code, at]) => {
          const g = e.guests.find((x) => x.code === code);
          return [
            ...head(s),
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
            <Btn
              small
              kind="soft"
              onClick={LIVE ? () => void saveReal() : save}
            >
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

/** The text only has the link. The organiser passes the code on, so a text that goes astray opens nothing. */
const LinkCode = ({
  name,
  phone,
  code,
  onClose,
}: {
  name: string;
  phone: string;
  code: string;
  onClose: () => void;
}) => (
  <Once
    title={`Code for ${name}`}
    code={code}
    what="code"
    text={spaced(code)}
    onClose={onClose}
    rows={[
      { label: "We texted", value: phone },
      { label: "They need", value: "The link in that text, and this code" },
    ]}
  >
    Tell {name.split(" ")[0]} this code, or send it yourself. You won’t see it
    again after you close this.
  </Once>
);

function InviteSheet({
  change,
  onClose,
}: {
  change: ChangeDoor;
  onClose: () => void;
}) {
  const e = useEv();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gate, setGate] = useState(e.gates[0] ?? "");
  const [tried, setTried] = useState(false);
  const [code, setCode] = useState("");
  const { busy, error, run } = useSaving();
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
    const who = { name: name.trim(), phone: phone.trim() };
    void run(async () => {
      const made = await change(
        (at) =>
          api.post<{ code: string }>(`${at}/passes`, { ...who, spot: gate }),
        (x) => ({
          door: [
            ...x.door,
            { id: newId(), ...who, gate, state: "invited", scans: 0 },
          ],
        }),
      );
      toast(`Invite sent to ${who.name}`);
      if (made) setCode(made.code);
      else onClose();
    });
  };
  if (code)
    return <LinkCode name={name} phone={phone} code={code} onClose={onClose} />;
  return (
    <Sheet
      open
      onClose={onClose}
      title="Invite door staff"
      actions={
        <Btn onClick={send} busy={busy}>
          Send invite
        </Btn>
      }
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
          hint={
            LIVE && gate.startsWith("stand:")
              ? "They can only scan at this stand"
              : "They can switch on the night"
          }
        >
          <SpotOptions />
        </Select>
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}

const hasPin = (d: DoorHand): d is DoorHand & { pin: ScanPin } => !!d.pin;
/** What to say beside a PIN: how many are on it, or why nobody can be. */
function PinStatus({ hand }: { hand: DoorHand & { pin: ScanPin } }) {
  const now = rightNow(useEv().timezone);
  const state = pinState(hand, now);
  const n = hand.pin.phones.length;
  if (state === "over") return <Status>Ran out</Status>;
  if (state === "early")
    return <Status>{`Starts ${moment(hand.pin.from ?? "", now)}`}</Status>;
  return n ? (
    <Status tone="info">{`${num(n)} using it`}</Status>
  ) : (
    <Status>Not used yet</Status>
  );
}

function Door({
  all,
  change,
  onAdd,
}: {
  all: DoorHand[];
  change: ChangeDoor;
  onAdd: (way: "link" | "pin") => void;
}) {
  const e = useEv();
  const [open, setOpen] = useState<string | null>(null);
  const team = all.filter((d) => d.state !== "removed");
  const hand = team.find((d) => d.id === open);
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
                ) : d.expired ? (
                  <Status>Ran out</Status>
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
        <PinSheet
          key={hand.id}
          hand={hand}
          change={change}
          onClose={() => setOpen(null)}
        />
      )}
      <LinkSheet
        hand={hand?.pin ? undefined : hand}
        change={change}
        onClose={() => setOpen(null)}
      />
    </Card>
  );
}

/** Someone who was texted a link. */
function LinkSheet({
  hand,
  change,
  onClose,
}: {
  hand?: DoorHand;
  change: ChangeDoor;
  onClose: () => void;
}) {
  const e = useEv();
  const [asking, setAsking] = useState(false);
  // The sample changes as they pick. A real one waits for Save.
  const [draft, setDraft] = useState<{ id: string; spot: string } | null>(null);
  const [sent, setSent] = useState<{
    name: string;
    phone: string;
    code: string;
  } | null>(null);
  const { busy, error, run, clear } = useSaving();
  const spot = draft && draft.id === hand?.id ? draft.spot : (hand?.gate ?? "");
  const link = `${location.origin}${eventPath(e.id, `door?for=${hand?.id}`)}`;
  const close = () => {
    setAsking(false);
    setDraft(null);
    clear();
    onClose();
  };
  const put = (ask: (at: string) => Promise<unknown>, to: Partial<DoorHand>) =>
    change(ask, (o) => ({
      door: o.door.map((d) => (d.id === hand?.id ? { ...d, ...to } : d)),
    }));
  const again = () => {
    if (!hand) return;
    if (!LIVE) {
      toast(`Invite sent again to ${hand.name}`);
      return close();
    }
    void run(async () => {
      const made = await change(
        (at) => api.post<{ code: string }>(`${at}/passes/${hand.id}/again`),
        {},
      );
      close();
      if (made) setSent({ ...hand, code: made.code });
    }, `Invite sent again to ${hand.name}`);
  };
  if (sent) return <LinkCode {...sent} onClose={() => setSent(null)} />;
  return (
    <Sheet
      open={!!hand}
      onClose={close}
      title={hand?.name ?? ""}
      actions={
        hand && (
          <>
            {!LIVE && (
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
            )}
            {spot !== hand.gate && (
              <Btn
                busy={busy}
                onClick={() =>
                  void run(
                    () =>
                      put(
                        (at) => api.patch(`${at}/passes/${hand.id}`, { spot }),
                        {},
                      ),
                    `${hand.name} is on ${spotName(e, spot)} now`,
                  )
                }
              >
                Save
              </Btn>
            )}
            {(LIVE || hand.state === "invited") && (
              <Btn kind="soft" busy={busy} onClick={again}>
                {hand.state === "invited"
                  ? "Send invite again"
                  : "Text a new link"}
              </Btn>
            )}
            <Btn
              kind="ghost"
              onClick={() => {
                clear();
                setAsking(true);
              }}
            >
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
            value={spot}
            onChange={(x) =>
              LIVE
                ? setDraft({ id: hand.id, spot: x.target.value })
                : void put(async () => {}, { gate: x.target.value })
            }
          >
            <SpotOptions />
          </Select>
          {LIVE && (
            <p className="k-soft text-[14px] leading-normal">
              {hand.expired
                ? "Their link has run out. "
                : hand.state === "invited"
                  ? "They haven’t opened the scanner yet. "
                  : ""}
              A new link comes with a new code, and their old link stops
              working.
            </p>
          )}
          {!asking && <FormAlert message={error} />}
        </div>
      )}
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title={`Remove ${hand?.name}?`}
        action="Remove"
        danger
        busy={busy}
        onConfirm={() =>
          void run(
            () =>
              put((at) => api.delete(`${at}/passes/${hand?.id}`), {
                state: "removed",
              }),
            `${hand?.name} can’t scan any more`,
          ).then((ok) => ok && close())
        }
      >
        Their scanner stops working straight away. People they’ve already let in
        stay checked in.
        <FormAlert message={error} />
      </Confirm>
    </Sheet>
  );
}

function Gates({ team }: { team: DoorHand[] }) {
  const e = useEv();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const put = async (gates: string[]) => {
    if (busy) return false;
    setBusy(true);
    const ok = await tap(() =>
      saveEvent(e.id, (at) => api.patch(at, { gates }), { gates }),
    );
    setBusy(false);
    return ok;
  };
  const add = async () => {
    const g = name.trim();
    if (!g) return;
    if (e.gates.some((x) => x.toLowerCase() === g.toLowerCase()))
      return toast(`You already have ${g}`);
    if (await put([...e.gates, g])) setName("");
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
                  if (team.some((d) => d.gate === g && d.state !== "removed"))
                    return toast(`Move the staff off ${g} first`);
                  void put(e.gates.filter((x) => x !== g));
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
          void add();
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
  const { desk, cut, again, change } = useDesk(e, day);
  const title = "Check-in";
  if (!desk)
    return (
      <Page title={title}>
        {cut ? (
          <Notice
            tone="bad"
            title="We couldn’t get the door’s figures"
            alert
            actions={
              <Btn small kind="soft" onClick={() => void again()}>
                Try again
              </Btn>
            }
          >
            Check your connection. We’ll keep trying too.
          </Notice>
        ) : (
          <Loading>Counting who’s in</Loading>
        )}
      </Page>
    );
  const { due, here, flow, latest, twice, team } = desk;
  const started = here > 0;
  const now = desk.on && !isOver(e);
  const finished = e.status === "finished";
  const done = finished || (LIVE && e.status === "cancelled");
  const doors = e.start?.slice(11, 16);
  const gates = desk.gates.filter((g) => g.value);
  const busiest = flow.values.indexOf(Math.max(...flow.values));

  return (
    <Page
      title={title}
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
      {cut && (
        <Notice tone="warn" title="These figures may be a little old">
          We can’t reach BRDRS right now. They’ll catch up by themselves.
        </Notice>
      )}
      {started ? (
        <>
          <div className="ev-inside">
            <p>
              <b>{num(here)}</b>
              <span>
                {isOver(e)
                  ? `came, out of ${num(due)}`
                  : `inside, out of ${num(due)}`}
              </span>
            </p>
            <Meter value={here} max={due} label={`${pct(here, due)}% are in`} />
            <p className="small">
              <span>
                {isOver(e)
                  ? `${many(due - here, "person", "people")} didn’t come`
                  : `${num(due - here)} still to come`}
              </span>
              <span>{pct(here, due)}%</span>
            </p>
          </div>
          <div className="ev-two">
            <div className="ev-gap">
              {LIVE && now && <Find day={day} again={again} />}
              <Card
                title="Arrivals"
                note={
                  busiest >= 0 &&
                  `Busiest from ${clock(flow.times[busiest].padStart(5, "0"))}, with ${many(flow.values[busiest], "person", "people")} in half an hour`
                }
              >
                <LineChart
                  label={`People coming in through ${dayName(day)}`}
                  days={flow.times.map((t) => clock(t.padStart(5, "0")))}
                  series={[{ name: "People", values: flow.values }]}
                />
              </Card>
              <Door all={team} change={change} onAdd={add} />
            </div>
            <div className="ev-gap">
              {twice.length > 0 && (
                <Card
                  title="Got in twice"
                  note="Phones without signal let these tickets in again. Somebody may have shared theirs."
                  flush
                >
                  <div className="px-3 pb-3">
                    {twice.map((t) => (
                      <RowLink
                        key={`${t.name}${t.at}${t.gate}`}
                        title={t.name ?? "No name yet"}
                        note={`Second time at ${clock(t.at)}, ${spotName(e, t.gate)}`}
                      />
                    ))}
                  </div>
                </Card>
              )}
              {gates.length > 1 && (
                <Card title="By gate">
                  <BarList label="People by gate" items={gates} />
                </Card>
              )}
              <Card title={now ? "Just came in" : "Last to arrive"} flush>
                <div className="px-3 pb-3">
                  {latest.map((g) => (
                    <RowLink
                      key={g.code ?? `${g.name}${g.at}`}
                      {...(g.code && {
                        to: eventPath(e.id, `attendees?ticket=${g.code}`),
                      })}
                      title={g.name ?? "No name yet"}
                      note={`${g.tier}, ${g.gate}`}
                      end={
                        <span className="k-soft tabular-nums">
                          {clock(g.at)}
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
                {due
                  ? "people with a ticket"
                  : finished
                    ? "Nobody had a ticket"
                    : "Nobody has a ticket yet"}
              </span>
            </p>
            <p className="small">
              <span>
                {e.status === "cancelled"
                  ? "This event was cancelled, so no tickets work at the door."
                  : e.status === "postponed"
                    ? "Waiting for a new date. Everyone’s ticket carries over to it."
                    : finished
                      ? `It finished on ${dayName(days.at(-1) ?? day)}, and nobody was scanned in.`
                      : e.start
                        ? `Doors open ${dayName(day)}${doors && day === days[0] ? `, ${clock(doors)}` : ""}. ${countdown(day)}.`
                        : "Set your dates and the door list fills in."}
              </span>
            </p>
          </div>
          <div className="ev-two">
            {LIVE && now && <Find day={day} again={again} />}
            <Door all={team} change={change} onAdd={add} />
            <Gates team={team} />
          </div>
          {!done && (
            <>
              <Head title="How the door works" />
              <ol className="ev-how">
                <li>
                  <b>Invite</b>
                  <span>
                    Text someone a link, or give them a PIN to type in. No app
                    to install.
                  </span>
                </li>
                <li>
                  <b>Practise</b>
                  <span>
                    {LIVE
                      ? "Open the scanner before the day and try it on any ticket. Nothing counts until then."
                      : "The scanner has practice tickets, so everyone can see each answer before the day."}
                  </span>
                </li>
                <li>
                  <b>Scan</b>
                  <span>
                    It works without signal. Scans are sent when the phone is
                    back online.
                  </span>
                </li>
              </ol>
            </>
          )}
        </>
      )}
      <Visits day={day} count={desk.visits} />
      <div className="grid max-w-2xl gap-3">
        <Toggle
          title="Email me a summary when it’s over"
          note="Who came, who didn’t, and how each gate did"
          on={e.tell.summary}
          onChange={(summary) => {
            const tell = { ...e.tell, summary };
            void tap(
              () => saveEvent(e.id, (at) => api.patch(at, { tell }), { tell }),
              summary ? "We’ll email you the summary" : "No summary email",
            );
          }}
        />
      </div>
      {started && !isOver(e) && e.gates.length > 1 && <Gates team={team} />}
      {adding === "pin" ? (
        <MakePin change={change} onClose={close} />
      ) : (
        adding !== null && <InviteSheet change={change} onClose={close} />
      )}
    </Page>
  );
}
