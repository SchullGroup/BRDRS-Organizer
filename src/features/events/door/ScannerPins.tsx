import { Fragment, useState } from "react";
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
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import { addDays, clock, copy, many, newId, num, TODAY } from "../lib";
import { lend } from "../parts/lend";
import { useEv } from "../parts/useEv";
import { doorDay } from "../stats";
import { edit } from "../store";
import type { DoorHand, Ev, ScanPin } from "../types";
import { moment, newPin, pinState, RIGHT_NOW, spaced } from "./pins";
import { SpotOptions } from "./SpotOptions";
import { EVERY_GATE, spotName } from "./spots";
import "./scanner-pins.css";

const pinPath = (e: Ev) => eventPath(e.id, "pin");

const nextHour = () => {
  const h = Number(RIGHT_NOW.slice(11, 13)) + 1;
  return h > 23
    ? `${addDays(TODAY, 1)}T00:00`
    : `${TODAY}T${String(h).padStart(2, "0")}:00`;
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
        min={TODAY}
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

/** Makes a PIN, then shows it the one time. */
export function MakePin({ onClose }: { onClose: () => void }) {
  const e = useEv();
  const [name, setName] = useState("");
  const [gate, setGate] = useState(
    e.gates.length > 1 ? EVERY_GATE : (e.gates[0] ?? ""),
  );
  const [later, setLater] = useState(false);
  const [from, setFrom] = useState(
    e.start && e.start > RIGHT_NOW ? e.start : nextHour(),
  );
  const [until, setUntil] = useState(
    e.end && e.end > RIGHT_NOW ? e.end : `${addDays(TODAY, 1)}T23:00`,
  );
  const [tried, setTried] = useState(false);
  const [made, setMade] = useState<ScanPin | null>(null);
  const bad = {
    name: !name.trim() ? "Say who or what it’s for" : undefined,
    from: later && from <= RIGHT_NOW ? "This time has gone" : undefined,
    until:
      until <= RIGHT_NOW
        ? "This time has gone"
        : later && until <= from
          ? "This is before it starts working"
          : undefined,
  };
  const make = () => {
    setTried(true);
    showMistake();
    if (bad.name || bad.from || bad.until) return;
    const pin: ScanPin = {
      code: newPin(e),
      from: later ? from : null,
      until,
      phones: [],
    };
    edit(e.id, (x) => ({
      door: [
        ...x.door,
        {
          id: newId(),
          name: name.trim(),
          phone: "",
          gate,
          state: "ready",
          scans: 0,
          pin,
        },
      ],
    }));
    lend(e.id);
    setMade(pin);
  };

  if (made) {
    const works = `${made.from ? `From ${moment(made.from)}` : "Now"} until ${moment(made.until)}`;
    return (
      <Sheet
        open
        onClose={onClose}
        title={`PIN for ${name.trim()}`}
        actions={
          <>
            <Btn
              onClick={() => {
                void copy(
                  `Scan tickets for ${e.name}\n${location.origin}${pinPath(e)}\nPIN: ${spaced(made.code)}\nWorks: ${works}`,
                ).then((ok) =>
                  toast(
                    ok
                      ? "PIN and address copied"
                      : "Couldn’t copy. Write the PIN down instead",
                  ),
                );
              }}
            >
              Copy PIN and address
            </Btn>
            <Btn kind="soft" onClick={onClose}>
              Done
            </Btn>
          </>
        }
      >
        <div className="ev-gap">
          <div className="dr-number">
            <b aria-label={`PIN ${[...made.code].join(" ")}`}>
              {spaced(made.code)}
            </b>
            <p>
              Read it out or copy it now. You won’t see it again after you close
              this.
            </p>
          </div>
          <Lines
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
          />
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title="Make a scanner PIN"
      actions={<Btn onClick={make}>Make PIN</Btn>}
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
          {!later && doorDay(e) !== TODAY && (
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
      </div>
    </Sheet>
  );
}

/** Who's on a PIN, where it works, and turning it off. */
export function PinSheet({
  hand,
  onClose,
}: {
  hand: DoorHand & { pin: ScanPin };
  onClose: () => void;
}) {
  const e = useEv();
  const [asking, setAsking] = useState(false);
  const { pin } = hand;
  const state = pinState(hand);
  const gate = hand.gate === EVERY_GATE || e.gates.includes(hand.gate);
  const put = (change: Partial<DoorHand>) => {
    edit(e.id, (o) => ({
      door: o.door.map((d) => (d.id === hand.id ? { ...d, ...change } : d)),
    }));
    lend(e.id);
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title={hand.name}
      actions={
        <Btn kind="ghost" onClick={() => setAsking(true)}>
          Turn off this PIN
        </Btn>
      }
    >
      <div className="k-form gap-5!">
        <p className="k-soft leading-relaxed">
          {state === "over"
            ? `This PIN stopped working at ${moment(pin.until)}. Give it a later time if you still need it.`
            : state === "early"
              ? `This PIN starts working at ${moment(pin.from ?? "")}.`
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
                note={p.last ? `Last scan at ${clock(p.last)}` : "No scans yet"}
                end={
                  <b className="tabular-nums">
                    {gate ? `${num(p.scans)} let in` : many(p.scans, "scan")}
                  </b>
                }
              />
            ))}
          </div>
        )}
        <PlaceSelect value={hand.gate} onPick={(to) => put({ gate: to })} />
        <Moment
          label="Stops working"
          value={pin.until}
          onValue={(until) => put({ pin: { ...pin, until } })}
        />
      </div>
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title="Turn off this PIN?"
        action="Turn off"
        danger
        onConfirm={() => {
          put({ state: "removed" });
          toast(`The PIN for ${hand.name} is off`);
          onClose();
        }}
      >
        {pin.phones.length
          ? "Anyone using it loses the scanner straight away. "
          : "It stops working straight away. "}
        People already let in stay checked in. You can make another PIN any
        time.
      </Confirm>
    </Sheet>
  );
}
