import { useLayoutEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { CameraOff } from "lucide-react";
import { Mascot } from "@/kit/Mascot";
import { KitLink } from "@/kit/link";
import { LIVE } from "@/config/env";
import { eventPath } from "@/config/navigation";
import { useAuth } from "@/stores/auth-context";
import { useShow, useTitle } from "../lib";
import { QR } from "../parts/bits";
import { borrow } from "../parts/lend";
import { useEv } from "../parts/useEv";
import { expected, guestName, tierName } from "../stats";
import type { Guest } from "../types";
import { LiveScanner } from "./LiveScanner";
import { crew, type Verdict } from "./scan";
import { pinState } from "./pins";
import { ScanScreen } from "./ScanScreen";
import { allowed, gates } from "./spots";
import { useDoor } from "./useDoor";
import "./door.css";

const TRY: { kind: Verdict; name: string }[] = [
  { kind: "valid", name: "Good" },
  { kind: "used", name: "Used" },
  { kind: "wrong-day", name: "Wrong day" },
  { kind: "wrong-event", name: "Wrong event" },
  { kind: "refunded", name: "Refunded" },
  { kind: "not-found", name: "Made up" },
];

/** The sample has a practice camera and made-up guests. */
function SampleScanner() {
  const e = useEv();
  useTitle(`Door, ${e.name}`);
  const show = useShow();
  const [params] = useSearchParams();
  const { user } = useAuth();
  // Door staff have no account, so closing takes them back to their own link, never to a sign-in page.
  const mine = params.get("for");
  const phone = params.get("as") ?? undefined;
  const hand = e.door.find((x) => x.id === mine);
  const home =
    user && !mine
      ? eventPath(e.id, "check-in")
      : eventPath(
          e.id,
          hand?.pin
            ? `pin${phone ? `?as=${phone}` : ""}`
            : mine
              ? `door?for=${mine}`
              : "door",
        );
  const open = allowed(e, hand);
  const [at, setAt] = useState(params.get("gate") ?? "");
  const spot = open.find((x) => x.id === at) ?? open[0] ?? gates(e)[0];
  const [blocked, setBlocked] = useState(show === "denied");
  const [light, setLight] = useState(false);
  const [held, setHeld] = useState<Verdict>("valid");
  const [q, setQ] = useState(params.get("q") ?? "");
  const d = useDoor(e, spot, show, hand && { hand: hand.id, phone });
  const { result } = d;
  const known = !!hand;
  useLayoutEffect(() => {
    if (mine && !known) borrow(e.id);
  }, [mine, known, e.id]);

  const prefix = e.guests[0]?.code.split("-")[0] ?? "";
  const next = d.sample(held);
  const scanHeld = () => {
    if (held === "used") {
      const now = d.usedOnce();
      d.setSeen(now);
      d.scan(next, now);
    } else d.scan(next);
  };
  const words = q.toLowerCase().trim();
  const isIn = (g: Guest) => !!d.was(g);
  const found =
    words.length > 1
      ? expected(e, d.day)
          .filter((g) =>
            `${g.name ?? ""} ${g.email} ${g.code}`
              .toLowerCase()
              .includes(words),
          )
          // People still outside come first: they're the ones being looked for.
          .sort((a, b) => Number(isIn(a)) - Number(isIn(b)))
          .slice(0, 8)
      : [];

  // A PIN has to be typed on this phone first.
  if (
    hand?.pin &&
    pinState(hand) === "on" &&
    !hand.pin.phones.some((x) => x.id === phone)
  )
    return <Navigate to={eventPath(e.id, "pin")} replace />;
  // Turned off, run out or taken off the door while this phone was scanning.
  if (mine && (!hand || pinState(hand) !== "on" || !open.length))
    return (
      <main className="dr">
        <div className="dr-note">
          <Mascot mood="waiting" size={170} />
          <h1>
            {hand?.pin
              ? "This PIN has stopped working"
              : "You’re not on this door any more"}
          </h1>
          <p>
            Everyone you let in stays checked in. Ask {e.host} if you still need
            to scan.
          </p>
          {hand?.pin && (
            <KitLink className="dr-big" to={eventPath(e.id, "pin")}>
              Type another PIN
            </KitLink>
          )}
        </div>
      </main>
    );

  if (!e.guests.length)
    return (
      <main className="dr">
        <div className="dr-note">
          <Mascot mood="asleep" size={170} />
          <h1>No tickets to scan yet</h1>
          <p>
            Come back once people have bought. The scanner opens by itself with
            the list ready.
          </p>
          <KitLink className="dr-big" to={home}>
            {user && !mine
              ? "Back to check-in"
              : hand?.pin
                ? "Back"
                : "Back to your invite"}
          </KitLink>
        </div>
      </main>
    );

  const group =
    spot.kind === "gate" && result?.guest && result.verdict !== "not-found"
      ? crew(e, result.guest, d.day, d.seen)
      : null;
  return (
    <ScanScreen
      event={e.name}
      home={home}
      spots={open}
      spot={spot}
      onSpot={(id) => {
        setAt(id);
        d.forget();
      }}
      d={{
        ...d,
        last: d.last?.name ?? null,
        result: result && {
          ...result,
          name: result.guest && guestName(result.guest),
          group,
        },
        still: show === "valid",
      }}
      start={show === "type" ? "type" : show === "search" ? "find" : "camera"}
      picking={show === "gate"}
      torch={{ on: light, flip: () => setLight(!light) }}
      camera={
        <div className="dr-cam">
          <img src={e.page.saved.cover} alt="" />
          <button
            key={`${held}${next}`}
            type="button"
            className="dr-ticket"
            onClick={scanHeld}
            aria-label={`Scan the practice ticket: ${TRY.find((t) => t.kind === held)?.name}`}
          >
            <span>
              <b>{e.name}</b>
              <QR seed={next} label="" />
              <small>{next}</small>
            </span>
          </button>
          <i className="corners" aria-hidden />
          <p className="hint">Practice camera. Tap the ticket to scan it.</p>
        </div>
      }
      blocked={
        blocked && (
          <div className="dr-note">
            <CameraOff aria-hidden className="big" />
            <h1>The camera is blocked</h1>
            <p>
              Open your browser’s settings for this page and allow the camera.
              You can type codes until then.
            </p>
            <button
              type="button"
              className="dr-big soft"
              onClick={() => setBlocked(false)}
            >
              Try the camera again
            </button>
          </div>
        )
      }
      type={{
        label: "The last four of their code",
        before: `${prefix}-`,
        from: 4,
        length: 4,
        hint: "7K4Q",
        onCode: (code) => d.scan(`${prefix}-${code}`),
      }}
      find={{
        q,
        onQ: setQ,
        label: "Name or email",
        onPick: (code) => d.scan(code),
        none: `No one called “${q}” for ${d.practice ? "that day" : "today"}. Check the spelling, or ask for the email they paid with.`,
        found: found.map((g) => ({
          key: g.code,
          name: guestName(g),
          note:
            guestName(g).toLowerCase().includes(words) ||
            g.code.toLowerCase().includes(words)
              ? `${tierName(e, g.tier)}, ${g.code}`
              : g.email,
          isIn: isIn(g),
        })),
      }}
      tools={
        <div className="dr-try" role="group" aria-label="Practice tickets">
          {TRY.filter((t) => d.has(t.kind)).map((t) => (
            <button
              key={t.kind}
              type="button"
              aria-pressed={held === t.kind}
              onClick={() => setHeld(t.kind)}
            >
              {t.name}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={d.link === "offline"}
            onClick={d.link === "offline" ? d.goOnline : d.goOffline}
          >
            {d.link === "offline" ? "Go online" : "Go offline"}
          </button>
        </div>
      }
    />
  );
}

export const Scanner = LIVE ? LiveScanner : SampleScanner;
