import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Btn, Field, Loading, Outcome } from "@/kit/kit";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { showMistake } from "@/lib/showMistake";
import { ApiError, errorMessage } from "@/services/api/client";
import { day, many, newId, TODAY, useShow, useTitle } from "../lib";
import { PHOTOS } from "../media";
import { borrow, lend } from "../parts/lend";
import { useEv } from "../parts/useEv";
import { doorDay, isOver } from "../stats";
import { edit, findEvent } from "../store";
import type { DoorHand, ScanPin } from "../types";
import {
  asPhone,
  doorApi,
  heldFor,
  hold,
  noSignal,
  type DoorEvent,
  type Pass,
} from "./pass";
import { leave } from "./liveDoor";
import { moment, pinState, rightNow, spaced, TRIES, WAIT } from "./pins";
import { EVERY_GATE, spotName } from "./spots";
import "./door.css";
import "./scanner-pins.css";

type Ending = "early" | "over" | "off" | "locked";
/** The parts of the event this page shows. */
interface Host {
  name: string;
  host: string;
  cover: string;
  focus: string;
}
type PinHand = DoorHand & { pin: ScanPin };
const withPin = (all: DoorHand[]) => all.filter((d): d is PinHand => !!d.pin);
const ENDINGS: Record<string, Ending> = {
  early: "early",
  over: "over",
  stopped: "off",
  locked: "locked",
};

/** The sample checks PINs against its own list. */
function SamplePin() {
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
  const known = back?.pin.phones.find((p) => p.id === phone);
  const state = hand && pinState(hand);
  const end: Ending | null =
    ending ?? (ready && state && state !== "on" ? state : null);

  const again = () => {
    setParams({}, { replace: true });
    setEnding(null);
    setReady(false);
    setHandId(undefined);
    setTyped("");
    setFixing(false);
  };
  const check = () => {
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
  const start = () => {
    if (!hand) return;
    let as = known?.id;
    if (!as) {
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

  const who = {
    name: e.name,
    host: e.host,
    cover: e.page.saved.cover,
    focus: e.page.saved.focus,
  };
  if (isOver(e))
    return <Finished e={who} cancelled={e.status === "cancelled"} />;
  if (end)
    return (
      <PinEnd
        end={end}
        host={e.host}
        from={hand?.pin.from ?? e.start ?? rightNow()}
        until={hand?.pin.until ?? rightNow()}
        again={again}
      />
    );
  const today = doorDay(e) === TODAY;
  const sample = hands.find((d) => pinState(d) === "on");
  return ready && hand ? (
    <PinRight
      e={who}
      place={
        hand.gate === EVERY_GATE
          ? "at every gate"
          : `at ${spotName(e, hand.gate)}`
      }
      until={moment(hand.pin.until)}
      known={known?.name}
      name={name}
      onName={setName}
      onStart={start}
      again={again}
      practice={today ? null : doorDay(e)}
    />
  ) : (
    <PinBox
      e={who}
      typed={typed}
      onType={(to) => {
        setTyped(to);
        setFixing(false);
      }}
      onCheck={check}
      wrong={fixing ? TRIES - wrong : null}
      below={
        sample && (
          <p className="lead small">
            This is the sample version. Try {spaced(sample.pin.code ?? "")}.
          </p>
        )
      }
    />
  );
}

/** Refusals that end it, and what the page calls them. */
const REFUSED: Record<string, Ending> = {
  PIN_EARLY: "early",
  PIN_OVER: "over",
  PIN_OFF: "off",
  LOCKED: "locked",
};
type Going = DoorEvent | "loading" | "gone" | "failed";
/** The event, and the pass this phone already has for it: closing the scanner comes back here, and nobody types a PIN twice. */
async function atDoor(which: string) {
  const e = await doorApi.event(which);
  const held = heldFor(e.id);
  if (!held) return { e, pass: null };
  try {
    const pass = await asPhone(held.session)<Pass>("GET", "/me");
    hold({ ...held, ...pass });
    return { e, pass };
  } catch (error) {
    if (noSignal(error)) throw error;
    await leave(held);
    return { e, pass: null };
  }
}

/** The real one. The PIN is sent and forgotten: what the phone keeps is the pass it gets back. */
function LivePin() {
  const { eventId = "" } = useParams();
  const go = useNavigate();
  const [e, setE] = useState<Going>("loading");
  const [pass, setPass] = useState<Pass | null>(null);
  const [back, setBack] = useState(false);
  const [end, setEnd] = useState<{
    end: Ending;
    from?: string;
    until?: string;
  } | null>(null);
  const [typed, setTyped] = useState("");
  const [left, setLeft] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  useTitle(typeof e === "string" ? "Scan tickets" : `Scan tickets, ${e.name}`);

  const load = useCallback(() => {
    atDoor(eventId).then(
      (got) => {
        setE(got.e);
        setPass(got.pass);
        setBack(!!got.pass);
      },
      (error) =>
        setE(
          error instanceof ApiError && error.status === 404 ? "gone" : "failed",
        ),
    );
  }, [eventId]);
  useEffect(load, [load]);

  const again = () => {
    setPass(null);
    setBack(false);
    setEnd(null);
    setTyped("");
    setLeft(null);
    setTrouble("");
  };
  const sent = async (what: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setTrouble("");
    try {
      await what();
    } catch (error) {
      const { code, facts } =
        error instanceof ApiError ? error : { code: null, facts: {} };
      if (code === "WRONG_PIN") {
        setPass(null);
        if (facts.left) setLeft(Number(facts.left));
        else setEnd({ end: "locked" });
      } else if (code && REFUSED[code])
        setEnd({ end: REFUSED[code], ...facts });
      else if (code === "CANCELLED" || code === "OVER") load();
      else setTrouble(errorMessage(error, "That didn’t work. Try again"));
    }
    setBusy(false);
  };

  if (e === "loading") return <Loading>Finding the event</Loading>;
  if (e === "gone")
    return (
      <main>
        <Outcome mood="lost" title="We can’t find that event">
          Check the address with whoever gave you the PIN. Every letter counts.
        </Outcome>
      </main>
    );
  if (e === "failed")
    return (
      <main>
        <Outcome
          mood="oops"
          title="We can’t reach BRDRS"
          actions={
            <Btn
              onClick={() => {
                setE("loading");
                load();
              }}
            >
              Try again
            </Btn>
          }
        >
          Check this phone’s signal, then try again. You need a connection once,
          to open the scanner.
        </Outcome>
      </main>
    );
  if (e.state !== "open")
    return <Finished e={e} cancelled={e.state === "cancelled"} />;
  const now = rightNow(e.timezone);
  if (end)
    return (
      <PinEnd
        end={end.end}
        host={e.host}
        from={end.from ?? now}
        until={end.until ?? now}
        now={now}
        again={again}
      />
    );
  return pass ? (
    <PinRight
      e={e}
      place={
        pass.spot.id === EVERY_GATE ? "at every gate" : `at ${pass.spot.name}`
      }
      until={moment(pass.until, now)}
      link={pass.kind === "link"}
      known={back ? pass.name : undefined}
      name={name}
      onName={setName}
      busy={busy}
      trouble={trouble}
      onStart={() =>
        void sent(async () => {
          if (!back) {
            hold(await doorApi.openPin(e.id, typed, name.trim()));
            setTyped("");
          }
          void go(eventPath(e.id, "scan?pass"));
        })
      }
      again={() =>
        void sent(async () => {
          const held = heldFor(e.id);
          if (held) await leave(held);
          again();
        })
      }
      practice={e.today ? null : (e.day ?? null)}
    />
  ) : (
    <PinBox
      e={e}
      typed={typed}
      onType={(to) => {
        setTyped(to);
        setLeft(null);
      }}
      onCheck={() =>
        void sent(async () => setPass(await doorApi.pin(e.id, typed)))
      }
      wrong={left}
      busy={busy}
      trouble={trouble}
    />
  );
}

/** Where someone types the PIN they were given. No account, and it opens the same scanner as a texted link. */
export const PinPage = LIVE ? LivePin : SamplePin;

const Finished = ({ e, cancelled }: { e: Host; cancelled: boolean }) => (
  <main>
    <Outcome
      mood="waiting"
      title={cancelled ? `${e.name} was cancelled` : `${e.name} has finished`}
    >
      There’s nothing left to scan, so its PINs no longer work.
    </Outcome>
  </main>
);

function PinEnd({
  end,
  host,
  from,
  until,
  now,
  again,
}: {
  end: Ending;
  host: string;
  from: string;
  until: string;
  now?: string;
  again: () => void;
}) {
  const words = {
    early: {
      title: "Your PIN hasn’t started yet",
      text: `Your PIN starts working at ${moment(from, now)}. Come back to this page then and type it again.`,
    },
    over: {
      title: "This PIN has run out",
      text: `It stopped working at ${moment(until, now)}. Ask ${host} for a new one if you’re still needed.`,
    },
    off: {
      title: "This PIN has been turned off",
      text: `Ask ${host} for a new one if you still need to scan.`,
    },
    locked: {
      title: "Too many tries",
      text: `You can try again on this phone in ${WAIT}. If you’re needed sooner, ask ${host} to text you a link.`,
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

/** The photo, and a form over the bottom of it. */
export const DoorForm = ({
  e,
  onSubmit,
  children,
}: {
  e: Host;
  onSubmit: () => void;
  children: ReactNode;
}) => (
  <main className="dr-invite dr-pin">
    <img
      src={e.cover || PHOTOS.dj}
      alt=""
      style={{ objectPosition: e.focus }}
    />
    <form
      onSubmit={(x) => {
        x.preventDefault();
        onSubmit();
      }}
      noValidate
    >
      {children}
    </form>
  </main>
);

/** They're in. Their name goes beside what they scan. */
function PinRight({
  e,
  place,
  until,
  link,
  known,
  name,
  onName,
  onStart,
  again,
  practice,
  busy,
  trouble,
}: {
  e: Host;
  place: string;
  until: string;
  link?: boolean;
  known?: string;
  name: string;
  onName: (to: string) => void;
  onStart: () => void;
  again: () => void;
  /** The day it's practice until. */
  practice: string | null;
  busy?: boolean;
  trouble?: string;
}) {
  const [tried, setTried] = useState(false);
  return (
    <DoorForm
      e={e}
      onSubmit={() => {
        setTried(true);
        showMistake();
        if (known || name.trim()) onStart();
      }}
    >
      <h1 tabIndex={-1}>
        {known ? `Welcome back, ${known.split(" ")[0]}` : "You’re in"}
      </h1>
      <p className="lead">
        You’re scanning {place} for {e.name}. This {link ? "phone" : "PIN"}{" "}
        works until {until}.
      </p>
      {!known && (
        <Field
          label="Your name"
          value={name}
          maxLength={40}
          onChange={(x) => onName(x.target.value)}
          error={tried && !name.trim() ? "Type your name" : undefined}
          hint={`So ${e.host} knows who’s on the door`}
          autoComplete="given-name"
          autoFocus
        />
      )}
      {trouble && (
        <p className="err" role="alert">
          {trouble}
        </p>
      )}
      <div className="acts">
        <button type="submit" className="dr-big" aria-busy={busy || undefined}>
          {practice ? "Practise scanning" : "Open the scanner"}
        </button>
        {known && !link && (
          <button type="button" className="dr-big soft" onClick={again}>
            Use another PIN
          </button>
        )}
      </div>
      {practice && (
        <p className="lead small">
          It’s practice until {day(practice)}, so nothing you scan counts yet.
        </p>
      )}
    </DoorForm>
  );
}

function PinBox({
  e,
  typed,
  onType,
  onCheck,
  wrong,
  below,
  busy,
  trouble,
}: {
  e: Host;
  typed: string;
  onType: (to: string) => void;
  onCheck: () => void;
  /** How many tries are left, once one has been wrong. */
  wrong: number | null;
  below?: ReactNode;
  busy?: boolean;
  trouble?: string;
}) {
  return (
    <DoorForm e={e} onSubmit={() => typed.length === 6 && onCheck()}>
      <h1>
        <label htmlFor="pin">Type your PIN</label>
      </h1>
      <p className="lead">
        It opens the ticket scanner for {e.name}. {e.host} can give you one.
      </p>
      <CodeBox
        id="pin"
        value={typed}
        onChange={(to) => onType(to.replace(/\D/g, "").slice(0, 6))}
        inputMode="numeric"
        placeholder="000000"
        error={
          wrong !== null &&
          `That PIN isn’t right. Check the numbers. You have ${many(wrong, "try", "tries")} left.`
        }
      />
      {trouble && (
        <p className="err" role="alert">
          {trouble}
        </p>
      )}
      <button
        type="submit"
        className="dr-big"
        disabled={typed.length < 6}
        aria-busy={busy || undefined}
      >
        Continue
      </button>
      {below}
    </DoorForm>
  );
}

/** The one big box on this page and on the one a texted link opens. */
export function CodeBox({
  id,
  value,
  onChange,
  error,
  ...rest
}: {
  id: string;
  value: string;
  onChange: (to: string) => void;
  error: string | false;
  inputMode: "numeric" | "text";
  placeholder: string;
}) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (error) box.current?.select();
  }, [error]);
  return (
    <>
      <div className="dr-digits" data-bad={error ? "" : undefined}>
        <input
          ref={box}
          id={id}
          value={value}
          onChange={(x) => onChange(x.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="go"
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-e` : undefined}
          autoFocus
          {...rest}
        />
      </div>
      {error && (
        <p className="err" id={`${id}-e`} role="alert">
          {error}
        </p>
      )}
    </>
  );
}
