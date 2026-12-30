import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Field, Outcome } from "@/kit/kit";
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import { day, many, newId, TODAY, useShow, useTitle } from "../lib";
import { borrow, lend } from "../parts/lend";
import { useEv } from "../parts/useEv";
import { doorDay, isOver } from "../stats";
import { edit, findEvent } from "../store";
import type { DoorHand, ScanPin } from "../types";
import { moment, pinState, RIGHT_NOW, spaced, TRIES, WAIT } from "./pins";
import { EVERY_GATE, spotName } from "./spots";
import "./door.css";
import "./scanner-pins.css";

type Ending = "early" | "over" | "off" | "locked";
type PinHand = DoorHand & { pin: ScanPin };
const withPin = (all: DoorHand[]) => all.filter((d): d is PinHand => !!d.pin);
const ENDINGS: Record<string, Ending> = {
  early: "early",
  over: "over",
  stopped: "off",
  locked: "locked",
};

/** Where someone types the PIN they were given. No account, and it opens the same scanner as a texted link. */
export function PinPage() {
  const e = useEv();
  useTitle(`Scan tickets, ${e.name}`);
  const show = useShow();
  const go = useNavigate();
  const [params, setParams] = useSearchParams();
  const hands = withPin(e.door);
  // Closing the scanner comes back here with the phone it was, so nobody types their PIN twice.
  const phone = params.get("as");
  const back = hands.find((d) => d.pin.phones.some((p) => p.id === phone));
  const [handId, setHandId] = useState(
    back?.id ?? (show ? hands[0]?.id : undefined),
  );
  const hand = hands.find((d) => d.id === handId);
  const [ending, setEnding] = useState<Ending | null>(
    (show && ENDINGS[show]) || null,
  );
  const [ready, setReady] = useState(!!back || show === "ready");
  const [typed, setTyped] = useState(show === "wrong" ? "118240" : "");
  const [wrong, setWrong] = useState(show === "wrong" ? 1 : 0);
  const [fixing, setFixing] = useState(show === "wrong");
  const [name, setName] = useState("");
  const [tried, setTried] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const known = back?.pin.phones.find((p) => p.id === phone);
  const state = hand && pinState(hand);
  const end: Ending | null =
    ending ?? (ready && state && state !== "on" ? state : null);

  useEffect(() => {
    if (fixing) box.current?.select();
  }, [fixing, wrong]);

  const again = () => {
    setParams({}, { replace: true });
    setEnding(null);
    setReady(false);
    setHandId(undefined);
    setTyped("");
    setFixing(false);
  };
  // TODO(backend): the server checks the PIN, counts wrong tries for this phone and event, and hands back a session.
  const check = (x: FormEvent) => {
    x.preventDefault();
    if (typed.length < 6) return;
    const look = () =>
      withPin(findEvent(e.id)?.door ?? []).find((d) => d.pin.code === typed);
    let found = look();
    if (!found) {
      borrow(e.id);
      found = look();
    }
    if (!found) {
      const n = wrong + 1;
      setWrong(n);
      if (n >= TRIES) return setEnding("locked");
      return setFixing(true);
    }
    setHandId(found.id);
    setFixing(false);
    const s = pinState(found);
    if (s === "on") setReady(true);
    else setEnding(s);
  };
  const start = (x: FormEvent) => {
    x.preventDefault();
    if (!hand) return;
    let as = known?.id;
    if (!as) {
      setTried(true);
      showMistake();
      if (!name.trim()) return;
      as = newId();
      const mine = { id: as, name: name.trim(), scans: 0, last: null };
      edit(e.id, (o) => ({
        door: o.door.map((d) =>
          d.id === hand.id && d.pin
            ? { ...d, pin: { ...d.pin, phones: [...d.pin.phones, mine] } }
            : d,
        ),
      }));
      lend(e.id);
    }
    void go(eventPath(e.id, `scan?for=${hand.id}&as=${as}`));
  };

  if (isOver(e))
    return (
      <main>
        <Outcome
          mood="waiting"
          title={
            e.status === "cancelled"
              ? `${e.name} was cancelled`
              : `${e.name} has finished`
          }
        >
          There’s nothing left to scan, so its PINs no longer work.
        </Outcome>
      </main>
    );
  if (end) {
    const early = hand?.pin.from ?? e.start ?? RIGHT_NOW;
    const words = {
      early: {
        title: "Your PIN hasn’t started yet",
        text: `Your PIN starts working at ${moment(early)}. Come back to this page then and type it again.`,
      },
      over: {
        title: "This PIN has run out",
        text: `It stopped working at ${moment(hand?.pin.until ?? RIGHT_NOW)}. Ask ${e.host} for a new one if you’re still needed.`,
      },
      off: {
        title: "This PIN has been turned off",
        text: `Ask ${e.host} for a new one if you still need to scan.`,
      },
      locked: {
        title: "Too many tries",
        text: `You can try again on this phone in ${WAIT}. If you’re needed sooner, ask ${e.host} to text you a link.`,
      },
    }[end];
    return (
      <main>
        <Outcome
          mood={end === "locked" ? "oops" : "waiting"}
          title={words.title}
          actions={
            end !== "locked" && (
              <button
                type="button"
                className="dr-big soft dr-again"
                onClick={again}
              >
                Type another PIN
              </button>
            )
          }
        >
          {words.text}
        </Outcome>
      </main>
    );
  }

  const today = doorDay(e) === TODAY;
  const sample = hands.find((d) => pinState(d) === "on");
  return (
    <main className="dr-invite dr-pin">
      <img
        src={e.page.saved.cover}
        alt=""
        style={{ objectPosition: e.page.saved.focus }}
      />
      {ready && hand ? (
        <form onSubmit={start} noValidate>
          <h1 tabIndex={-1}>
            {known ? `Welcome back, ${known.name.split(" ")[0]}` : "You’re in"}
          </h1>
          <p className="lead">
            You’re scanning{" "}
            {hand.gate === EVERY_GATE
              ? "at every gate"
              : `at ${spotName(e, hand.gate)}`}{" "}
            for {e.name}. This PIN works until {moment(hand.pin.until)}.
          </p>
          {!known && (
            <Field
              label="Your name"
              value={name}
              maxLength={40}
              onChange={(x) => setName(x.target.value)}
              error={tried && !name.trim() ? "Type your name" : undefined}
              hint={`So ${e.host} knows who’s on the door`}
              autoComplete="given-name"
              autoFocus
            />
          )}
          <div className="acts">
            <button type="submit" className="dr-big">
              {today ? "Open the scanner" : "Practise scanning"}
            </button>
            {known && (
              <button type="button" className="dr-big soft" onClick={again}>
                Use another PIN
              </button>
            )}
          </div>
          {!today && (
            <p className="lead small">
              It’s practice until {day(doorDay(e))}, so nothing you scan counts
              yet.
            </p>
          )}
        </form>
      ) : (
        <form onSubmit={check} noValidate>
          <h1>
            <label htmlFor="pin">Type your PIN</label>
          </h1>
          <p className="lead">
            It opens the ticket scanner for {e.name}. {e.host} can give you one.
          </p>
          <div className="dr-digits" data-bad={fixing ? "" : undefined}>
            <input
              ref={box}
              id="pin"
              value={typed}
              onChange={(x) => {
                setTyped(x.target.value.replace(/\D/g, "").slice(0, 6));
                setFixing(false);
              }}
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="go"
              placeholder="000000"
              aria-invalid={fixing || undefined}
              aria-describedby={fixing ? "pin-e" : undefined}
              autoFocus
            />
          </div>
          {fixing && (
            <p className="err" id="pin-e" role="alert">
              That PIN isn’t right. Check the numbers. You have{" "}
              {many(TRIES - wrong, "try", "tries")} left.
            </p>
          )}
          <button type="submit" className="dr-big" disabled={typed.length < 6}>
            Continue
          </button>
          {sample && (
            // TODO(backend): sample version only.
            <p className="lead small">
              This is the sample version. Try {spaced(sample.pin.code)}.
            </p>
          )}
        </form>
      )}
    </main>
  );
}
