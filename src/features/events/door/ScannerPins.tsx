import { Fragment, useState, type ReactNode } from "react";
import {
  Btn,
  Confirm,
  Field,
  Lines,
  Pills,
  RowLink,
  Select,
  Sheet,
} from "@/kit/kit";
import { KitLink } from "@/kit/link";
import { toast } from "@/kit/toast";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import { api } from "@/services/api/client";
import { addDays, clock, copy, many, newId, num } from "../lib";
import { useSaving } from "../live/saving";
import { lend } from "../parts/lend";
import { useEv } from "../parts/useEv";
import type { DoorHand, Ev, ScanPin } from "../types";
import type { ChangeDoor } from "./desk";
import { moment, newPin, pinState, rightNow, spaced } from "./pins";
import { SpotOptions } from "./SpotOptions";
import { EVERY_GATE, isOn, spotName } from "./spots";
import "./scanner-pins.css";

/** By name once the page is public, which is easier to read out. */
const pinPath = (e: Ev) => eventPath((e.page.live && e.slug) || e.id, "pin");

const nextHour = (now: string) => {
  const today = now.slice(0, 10);
  const h = Number(now.slice(11, 13)) + 1;
  return h > 23
    ? `${addDays(today, 1)}T00:00`
    : `${today}T${String(h).padStart(2, "0")}:00`;
};

/** A day and a time, side by side. */
function Moment({
  label,
  value,
  onValue,
  error,
}: {
  label: string;
  value: string;
  onValue: (iso: string) => void;
  error?: string;
}) {
  const [d, t] = value.split("T");
  return (
    <div className="dr-moment">
      <Field
        label={label}
        type="date"
        min={rightNow(useEv().timezone).slice(0, 10)}
        value={d}
        onChange={(x) => x.target.value && onValue(`${x.target.value}T${t}`)}
        error={error}
      />
      <Field
        label="At"
        type="time"
        value={t}
        onChange={(x) => x.target.value && onValue(`${d}T${x.target.value}`)}
      />
    </div>
  );
}

function PlaceSelect({
  value,
  onPick,
}: {
  value: string;
  onPick: (gate: string) => void;
}) {
  const e = useEv();
  return (
    <Select
      label="What it can scan"
      value={value}
      onChange={(x) => onPick(x.target.value)}
    >
      {e.gates.length > 1 && <option value={EVERY_GATE}>Every gate</option>}
      <SpotOptions />
    </Select>
  );
}

/** A PIN, or the code that goes with a texted link. Only the person who made it sees it, and only now. */
export function Once({
  title,
  code,
  what,
  children,
  text,
  rows,
  onClose,
}: {
  title: string;
  code: string;
  what: "PIN" | "code";
  children: ReactNode;
  /** What the copy button copies. */
  text: string;
  rows: { label: string; value: ReactNode }[];
  onClose: () => void;
}) {
  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      actions={
        <>
          <Btn
            onClick={() => {
              void copy(text).then((ok) =>
                toast(
                  ok
                    ? what === "PIN"
                      ? "PIN and address copied"
                      : "Code copied"
                    : `Couldn’t copy. Write the ${what} down instead`,
                ),
              );
            }}
          >
            {what === "PIN" ? "Copy PIN and address" : "Copy code"}
          </Btn>
          <Btn kind="soft" onClick={onClose}>
            Done
          </Btn>
        </>
      }
    >
      <div className="ev-gap">
        <div className="dr-number">
          <b
            aria-label={`${what === "PIN" ? "PIN" : "Code"} ${[...code].join(" ")}`}
          >
            {spaced(code)}
          </b>
          <p>{children}</p>
        </div>
        <Lines rows={rows} />
      </div>
    </Sheet>
  );
}

/** Makes a PIN, then shows it the one time. */
export function MakePin({
  change,
  onClose,
}: {
  change: ChangeDoor;
  onClose: () => void;
}) {
  const e = useEv();
  const now = rightNow(e.timezone);
  const [name, setName] = useState("");
  const [gate, setGate] = useState(
    e.gates.length > 1 ? EVERY_GATE : (e.gates[0] ?? ""),
  );
  const [later, setLater] = useState(false);
  const [from, setFrom] = useState(
    e.start && e.start > now ? e.start : nextHour(now),
  );
  const [until, setUntil] = useState(
    e.end && e.end > now ? e.end : `${addDays(now.slice(0, 10), 1)}T23:00`,
  );
  const [tried, setTried] = useState(false);
  const [code, setCode] = useState("");
  const { busy, error, run } = useSaving();
  const bad = {
    name: !name.trim() ? "Say who or what it’s for" : undefined,
    from: later && from <= now ? "This time has gone" : undefined,
    until:
      until <= now
        ? "This time has gone"
        : later && until <= from
          ? "This is before it starts working"
          : undefined,
  };
  const make = () => {
    setTried(true);
    showMistake();
    if (bad.name || bad.from || bad.until) return;
    const pin = { from: later ? from : null, until };
    const made = LIVE ? "" : newPin(e);
    void run(async () => {
      const said = await change(
        (at) =>
          api.post<{ code: string }>(`${at}/pins`, {
            name: name.trim(),
            spot: gate,
            ...pin,
          }),
        (x) => ({
          door: [
            ...x.door,
            {
              id: newId(),
              name: name.trim(),
              phone: "",
              gate,
              state: "ready",
              scans: 0,
              pin: { ...pin, code: made, phones: [] },
            },
          ],
        }),
      );
      lend(e.id);
      setCode(said?.code ?? made);
    });
  };

  if (code) {
    const works = `${later ? `From ${moment(from, now)}` : "Now"} until ${moment(until, now)}`;
    return (
      <Once
        title={`PIN for ${name.trim()}`}
        code={code}
        what="PIN"
        text={`Scan tickets for ${e.name}\n${location.origin}${pinPath(e)}\nPIN: ${spaced(code)}\nWorks: ${works}`}
        onClose={onClose}
        rows={[
          {
            label: "They open",
            value: (
              <KitLink className="k-link dr-at" to={pinPath(e)}>
                {/* Long names go onto the next line at a slash, not mid-word. */}
                {`${location.host}${pinPath(e)}`.split("/").map((x, i) => (
                  <Fragment key={x}>
                    {i > 0 && (
                      <>
                        /<wbr />
                      </>
                    )}
                    {x}
                  </Fragment>
                ))}
              </KitLink>
            ),
          },
          { label: "It can scan", value: spotName(e, gate) },
          { label: "It works", value: works },
        ]}
      >
        Read it out or copy it now. You won’t see it again after you close this.
      </Once>
    );
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title="Make a scanner PIN"
      actions={
        <Btn onClick={make} busy={busy}>
          Make PIN
        </Btn>
      }
    >
      <div className="k-form gap-5!">
        <p className="k-soft leading-relaxed">
          Whoever you give it to types it in and scans on their own phone. More
          than one person can use the same PIN. They see names and tickets, and
          nothing about money.
        </p>
        <Field
          label="Who or what is it for?"
          value={name}
          maxLength={40}
          onChange={(x) => setName(x.target.value)}
          error={tried ? bad.name : undefined}
          placeholder="Main gate helpers"
          autoComplete="off"
        />
        <PlaceSelect value={gate} onPick={setGate} />
        <div className="grid gap-3">
          <span className="k-legend">Starts working</span>
          <Pills
            label="Starts working"
            value={later ? "later" : "now"}
            onPick={(id) => setLater(id === "later")}
            items={[
              { id: "now", name: "Straight away" },
              { id: "later", name: "Later" },
            ]}
          />
          {!later && !isOn(e) && (
            <p className="k-soft text-[14px] leading-normal">
              They can practise before the day. Nothing they scan counts until
              then.
            </p>
          )}
        </div>
        {later && (
          <Moment
            label="Start day"
            value={from}
            onValue={setFrom}
            error={tried ? bad.from : undefined}
          />
        )}
        <Moment
          label="Stops working"
          value={until}
          onValue={setUntil}
          error={tried ? bad.until : undefined}
        />
        <FormAlert message={error} />
      </div>
    </Sheet>
  );
}

/** Who's on a PIN, where it works, and turning it off. */
export function PinSheet({
  hand,
  change,
  onClose,
}: {
  hand: DoorHand & { pin: ScanPin };
  change: ChangeDoor;
  onClose: () => void;
}) {
  const e = useEv();
  const now = rightNow(e.timezone);
  const [asking, setAsking] = useState(false);
  const { busy, error, run, clear } = useSaving();
  const { pin } = hand;
  const state = pinState(hand, now);
  const gate = hand.gate === EVERY_GATE || e.gates.includes(hand.gate);
  // The sample changes as they pick. A real one waits for Save.
  const [spot, setSpot] = useState(hand.gate);
  const [until, setUntil] = useState(pin.until);
  const changed = LIVE && (spot !== hand.gate || until !== pin.until);
  const put = async (
    ask: (at: string) => Promise<unknown>,
    to: Partial<DoorHand>,
  ) => {
    await change(ask, (o) => ({
      door: o.door.map((d) => (d.id === hand.id ? { ...d, ...to } : d)),
    }));
    lend(e.id);
  };
  const save = () =>
    void run(
      () =>
        put(
          (at) =>
            api.patch(`${at}/passes/${hand.id}`, {
              ...(spot !== hand.gate && { spot }),
              ...(until !== pin.until && { until }),
            }),
          {},
        ),
      "Saved",
    );
  return (
    <Sheet
      open
      onClose={onClose}
      title={hand.name}
      actions={
        <>
          {changed && (
            <Btn onClick={save} busy={busy}>
              Save
            </Btn>
          )}
          <Btn
            kind="ghost"
            onClick={() => {
              clear();
              setAsking(true);
            }}
          >
            Turn off this PIN
          </Btn>
        </>
      }
    >
      <div className="k-form gap-5!">
        <p className="k-soft leading-relaxed">
          {state === "over"
            ? `This PIN stopped working at ${moment(pin.until, now)}. Give it a later time if you still need it.`
            : state === "early"
              ? `This PIN starts working at ${moment(pin.from ?? "", now)}.`
              : pin.phones.length
                ? `${many(pin.phones.length, "person has", "people have")} typed this PIN in.`
                : "Nobody has typed this PIN in yet."}
        </p>
        {pin.phones.length > 0 && (
          <div className="dr-phones">
            {pin.phones.map((p) => (
              <RowLink
                key={p.id}
                title={p.name}
                note={
                  p.last
                    ? `Last scan at ${p.last.includes("T") ? moment(p.last, now) : clock(p.last)}`
                    : "No scans yet"
                }
                end={
                  <b className="tabular-nums">
                    {gate ? `${num(p.scans)} let in` : many(p.scans, "scan")}
                  </b>
                }
              />
            ))}
          </div>
        )}
        <PlaceSelect
          value={LIVE ? spot : hand.gate}
          onPick={(to) =>
            LIVE ? setSpot(to) : void put(async () => {}, { gate: to })
          }
        />
        <Moment
          label="Stops working"
          value={LIVE ? until : pin.until}
          onValue={(to) =>
            LIVE
              ? setUntil(to)
              : void put(async () => {}, { pin: { ...pin, until: to } })
          }
        />
        {!asking && <FormAlert message={error} />}
      </div>
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title="Turn off this PIN?"
        action="Turn off"
        danger
        busy={busy}
        onConfirm={() =>
          void run(
            () =>
              put((at) => api.delete(`${at}/passes/${hand.id}`), {
                state: "removed",
              }),
            `The PIN for ${hand.name} is off`,
          ).then((ok) => ok && onClose())
        }
      >
        {pin.phones.length
          ? "Anyone using it loses the scanner straight away. "
          : "It stops working straight away. "}
        People already let in stay checked in. You can make another PIN any
        time.
        <FormAlert message={error} />
      </Confirm>
    </Sheet>
  );
}
