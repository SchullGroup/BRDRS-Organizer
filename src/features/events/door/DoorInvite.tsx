import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { BatteryCharging, CloudOff, ScanLine, Search } from "lucide-react";
import { Btn, Confirm, Loading, Outcome } from "@/kit/kit";
import { FormAlert } from "@/components/ui/FormAlert";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { ApiError, errorMessage } from "@/services/api/client";
import {
  clock,
  day,
  many,
  TODAY,
  useShow,
  useTitle,
  whereabouts,
} from "../lib";
import { PHOTOS } from "../media";
import { useEv } from "../parts/useEv";
import { doorDay } from "../stats";
import { edit } from "../store";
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
import { CodeBox, DoorForm } from "./PinPage";
import { WAIT } from "./pins";
import { spotName } from "./spots";
import "./door.css";

/** The sample finds its invite in the event's own list. */
function SampleInvite() {
  const e = useEv();
  useTitle(`Work the door at ${e.name}`);
  const show = useShow();
  const asked = useSearchParams()[0].get("for");
  const [handId] = useState(
    () =>
      (
        e.door.find((d) => d.id === asked) ??
        e.door.find((d) => d.state === "invited") ??
        e.door.find((d) => d.state !== "removed")
      )?.id,
  );
  const hand = e.door.find((d) => d.id === handId);
  const [step, setStep] = useState<Ending | "invite" | "ready">(
    show === "ready" ||
      show === "declined" ||
      show === "expired" ||
      show === "removed"
      ? show
      : asked && hand?.state === "removed"
        ? "removed"
        : asked && (hand?.state === "ready" || hand?.state === "scanning")
          ? "ready"
          : "invite",
  );
  const [asking, setAsking] = useState(false);
  const answer = (yes: boolean) => {
    if (hand)
      edit(e.id, (x) => ({
        door: x.door.map((d) =>
          d.id === hand.id
            ? { ...d, state: yes ? ("ready" as const) : ("removed" as const) }
            : d,
        ),
      }));
    setAsking(false);
    setStep(yes ? "ready" : "declined");
  };
  const at = hand?.gate ?? e.gates[0];
  const gate = spotName(e, at);
  if (step !== "invite" && step !== "ready")
    return <InviteEnd end={step} host={e.host} event={e.name} />;
  if (step === "ready")
    return (
      <OnTheDoor
        place={gate}
        on={doorDay(e) === TODAY}
        day={doorDay(e)}
        to={eventPath(
          e.id,
          `scan?gate=${encodeURIComponent(at)}${hand ? `&for=${hand.id}` : ""}`,
        )}
      />
    );
  return (
    <Invite
      event={e.name}
      host={e.host}
      cover={e.page.saved.cover}
      focus={e.page.saved.focus}
      name={hand?.name}
      place={gate}
      when={`${day(doorDay(e))}${e.start ? `, doors at ${clock(e.start.slice(11, 16))}` : ""}`}
      where={whereabouts(e)}
      onYes={() => answer(true)}
      onNo={() => setAsking(true)}
    >
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title="Tell them you can’t make it?"
        action="Yes, tell them"
        onConfirm={() => answer(false)}
      >
        {e.host} will find someone else for {gate}.
      </Confirm>
    </Invite>
  );
}

/** Refusals that end it, and what the page calls them. */
const REFUSED: Record<string, Ending | undefined> = {
  EXPIRED: "expired",
  REMOVED: "removed",
  LOCKED: "locked",
  CANCELLED: "cancelled",
  OVER: "over",
};

/** The real one. The address says who it's for. The code from whoever invited them says it's really them. */
function LiveInvite() {
  const { eventId = "" } = useParams();
  const token = useSearchParams()[0].get("for") ?? "";
  const [pass, setPass] = useState<Pass | null>(null);
  /** Who to ask, when the link is refused before saying whose it is. */
  const [about, setAbout] = useState<DoorEvent | null>(null);
  const [end, setEnd] = useState<Ending | null>(token ? null : "none");
  const [step, setStep] = useState<"invite" | "code" | "ready">("invite");
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  useTitle(pass ? `Work the door at ${pass.event.name}` : "Work the door");

  const load = useCallback(() => {
    if (token)
      atInvite(token).then(
        ({ pass, here }) => {
          setPass(pass);
          setStep(here ? "ready" : pass.state === "ready" ? "code" : "invite");
          setEnd(pass.event.state === "open" ? null : pass.event.state);
        },
        async (error) => {
          const why = endOf(error) ?? "failed";
          const event =
            why === "failed"
              ? null
              : await doorApi.event(eventId).catch(() => null);
          setAbout(event);
          setEnd(event && event.state !== "open" ? event.state : why);
        },
      );
  }, [token, eventId]);
  useEffect(load, [load]);

  const send = async (what: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setTrouble("");
    try {
      await what();
    } catch (error) {
      const ended = endOf(error);
      if (error instanceof ApiError && error.code === "WRONG_CODE") {
        if (error.facts.left) setLeft(Number(error.facts.left));
        else setEnd("locked");
      } else if (ended) setEnd(ended);
      else setTrouble(errorMessage(error, "That didn’t work. Try again"));
    }
    setBusy(false);
  };

  if (end)
    return (
      <InviteEnd
        end={end}
        host={(pass?.event ?? about)?.host}
        event={(pass?.event ?? about)?.name}
        again={() => {
          setEnd(null);
          load();
        }}
      />
    );
  if (!pass) return <Loading>Opening your invite</Loading>;
  const { event: e, spot } = pass;
  if (step === "ready")
    return (
      <OnTheDoor
        place={spot.name}
        on={!!e.today}
        day={e.day}
        to={eventPath(e.id, "scan?pass")}
      />
    );
  if (step === "code")
    return (
      <DoorForm
        e={e}
        onSubmit={() => {
          if (typed.length === 6)
            void send(async () => {
              hold(await doorApi.open(token, typed));
              setTyped("");
              setStep("ready");
            });
        }}
      >
        <h1>
          <label htmlFor="code">Type your code</label>
        </h1>
        <p className="lead">
          {pass.state === "ready"
            ? `To scan for ${e.name} on this phone, type the code ${e.host} gave you. The scanner closes on any other phone you opened it on.`
            : `${e.host} has a code for you. Ask them for it if they haven’t sent it yet.`}
        </p>
        <CodeBox
          id="code"
          value={typed}
          onChange={(to) => {
            setTyped(
              to
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, "")
                .slice(0, 6),
            );
            setLeft(null);
          }}
          inputMode="text"
          placeholder="ABC234"
          error={
            left !== null &&
            `That code isn’t right. Check each letter and number. You have ${many(left, "try", "tries")} left.`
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
      </DoorForm>
    );
  return (
    <Invite
      event={e.name}
      host={e.host}
      cover={e.cover}
      focus={e.focus}
      name={pass.name}
      place={spot.name}
      when={
        e.day
          ? `${day(e.day)}${e.start?.startsWith(e.day) ? `, doors at ${clock(e.start.slice(11, 16))}` : ""}`
          : e.dates
      }
      where={[e.venue, e.city].filter(Boolean).join(", ")}
      onYes={() => setStep("code")}
      onNo={() => setAsking(true)}
    >
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title="Tell them you can’t make it?"
        action="Yes, tell them"
        busy={busy}
        onConfirm={() =>
          void send(async () => {
            await doorApi.decline(token);
            setEnd("declined");
          })
        }
      >
        {e.host} will find someone else for {spot.name}.
        <FormAlert message={trouble} />
      </Confirm>
    </Invite>
  );
}

/** Who the link is for, and whether this phone has already opened it. */
async function atInvite(token: string) {
  const pass = await doorApi.look(token);
  const held = heldFor(pass.event.id);
  if (held?.kind !== "link" || held.name !== pass.name)
    return { pass, here: false };
  try {
    const fresh = await asPhone(held.session)<Pass>("GET", "/me");
    hold({ ...held, ...fresh });
    return { pass: fresh, here: true };
  } catch (error) {
    if (noSignal(error)) throw error;
    await leave(held);
    return { pass, here: false };
  }
}
const endOf = (error: unknown): Ending | null => {
  if (!(error instanceof ApiError)) return null;
  const { code, status } = error;
  if (code === "WRONG_CODE") return null;
  return REFUSED[code ?? ""] ?? ([400, 404].includes(status) ? "none" : null);
};

/** What door staff see when they open the link in their text. */
export const DoorInvite = LIVE ? LiveInvite : SampleInvite;

type Ending =
  | "expired"
  | "removed"
  | "declined"
  | "locked"
  | "cancelled"
  | "over"
  | "none"
  | "failed";
/** `host` is missing when the link was refused before saying whose it was. */
function InviteEnd({
  end,
  host = "whoever invited you",
  event = "the event",
  again,
}: {
  end: Ending;
  host?: string;
  event?: string;
  again?: () => void;
}) {
  const Host = host[0].toUpperCase() + host.slice(1);
  const { mood, title, text } = {
    expired: {
      mood: "waiting" as const,
      title: "This link has run out",
      text: `Ask ${host} to send the invite again. It only takes them a moment.`,
    },
    removed: {
      mood: "oops" as const,
      title: "You’re not on this door any more",
      text: `${Host} changed the door team for ${event}. Check with them if you weren’t expecting this.`,
    },
    declined: {
      mood: "hello" as const,
      title: "Thanks for letting them know",
      text: `We’ve told ${host} you can’t make it. You can close this page.`,
    },
    locked: {
      mood: "oops" as const,
      title: "Too many tries",
      text: `You can try again in ${WAIT}. If you’re needed sooner, ask ${host} to send the invite again. It comes with a new code.`,
    },
    cancelled: {
      mood: "waiting" as const,
      title: `${event[0].toUpperCase() + event.slice(1)} was cancelled`,
      text: "There’s nothing to scan, so you’re not needed on the door.",
    },
    over: {
      mood: "waiting" as const,
      title: `${event[0].toUpperCase() + event.slice(1)} has finished`,
      text: "There’s nothing left to scan. Thanks for working the door.",
    },
    none: {
      mood: "lost" as const,
      title: "This link doesn’t work",
      text: "Open it again from the text you were sent. If it still doesn’t work, a newer text may have replaced it, so ask whoever invited you.",
    },
    failed: {
      mood: "oops" as const,
      title: "We can’t reach BRDRS",
      text: "Check this phone’s signal, then try again. You need a connection once, to open the scanner.",
    },
  }[end];
  return (
    <main>
      <Outcome
        mood={mood}
        title={title}
        actions={end === "failed" && <Btn onClick={again}>Try again</Btn>}
      >
        {text}
      </Outcome>
    </main>
  );
}

const OnTheDoor = ({
  place,
  on,
  day: when,
  to,
}: {
  place: string;
  on: boolean;
  day: string | null;
  to: string;
}) => (
  <main>
    <Outcome
      mood="happy"
      title="You’re on the door"
      actions={
        <Btn to={to}>{on ? "Open the scanner" : "Practise scanning"}</Btn>
      }
    >
      {place}
      {when && `, ${day(when)}`}.{" "}
      {on
        ? "Your scanner is ready. Open this same link if you need to get back to it."
        : "Open this same link on the night and the scanner is ready to go."}
    </Outcome>
  </main>
);

function Invite({
  event,
  host,
  cover,
  focus,
  name,
  place,
  when,
  where,
  onYes,
  onNo,
  children,
}: {
  event: string;
  host: string;
  cover: string;
  focus: string;
  name?: string;
  place: string;
  when: string;
  where: string;
  onYes: () => void;
  onNo: () => void;
  children: ReactNode;
}) {
  return (
    <main className="dr-invite">
      <img src={cover || PHOTOS.dj} alt="" style={{ objectPosition: focus }} />
      <div>
        <h1>Work the door at {event}?</h1>
        <p className="lead">
          {name ? `Hi ${name.split(" ")[0]}. ` : ""}
          {host} would like you on {place}.
        </p>
        <dl>
          <div>
            <dt>When</dt>
            <dd>{when}</dd>
          </div>
          <div>
            <dt>Where</dt>
            <dd>{where}</dd>
          </div>
        </dl>
        <ul>
          <li>
            <ScanLine aria-hidden />
            Your phone is the scanner. You’ll need to allow the camera.
          </li>
          <li>
            <CloudOff aria-hidden />
            It keeps working if the signal drops.
          </li>
          <li>
            <BatteryCharging aria-hidden />
            Bring a charger. Scanning uses a lot of battery.
          </li>
          <li>
            <Search aria-hidden />
            You can look people up by name if a code won’t scan.
          </li>
        </ul>
        <div className="acts">
          <button type="button" className="dr-big" onClick={onYes}>
            I’ll be there
          </button>
          <button type="button" className="dr-big soft" onClick={onNo}>
            I can’t make it
          </button>
        </div>
      </div>
      {children}
    </main>
  );
}
