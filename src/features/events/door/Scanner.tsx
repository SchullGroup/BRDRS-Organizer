import { useEffect, useLayoutEffect, useState, type FormEvent } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import {
  CameraOff,
  Check,
  Clock,
  CloudOff,
  Flashlight,
  Keyboard,
  RefreshCw,
  Search,
  SearchX,
  Undo2,
  X,
} from "lucide-react";
import { Mascot } from "@/kit/Mascot";
import { KitLink } from "@/kit/link";
import { PickOne, Sheet } from "@/kit/kit";
import { eventPath } from "@/config/navigation";
import { useAuth } from "@/stores/auth-context";
import { day as dayName, many, num, useShow, useTitle } from "../lib";
import { QR } from "../parts/bits";
import { borrow } from "../parts/lend";
import { useEv } from "../parts/useEv";
import { doorDay, expected, guestName, tierName } from "../stats";
import type { Guest } from "../types";
import { crew, type Verdict } from "./scan";
import { pinState } from "./pins";
import { allowed, gates } from "./spots";
import { useDoor, type Link } from "./useDoor";
import "./door.css";

const GLYPH = {
  valid: Check,
  used: X,
  "wrong-day": Clock,
  "wrong-event": X,
  refunded: X,
  "not-found": SearchX,
};
const TONE: Record<Verdict, "good" | "bad" | "warn"> = {
  valid: "good",
  used: "bad",
  "wrong-day": "warn",
  "wrong-event": "warn",
  refunded: "bad",
  "not-found": "bad",
};
const TRY: { kind: Verdict; name: string }[] = [
  { kind: "valid", name: "Good" },
  { kind: "used", name: "Used" },
  { kind: "wrong-day", name: "Wrong day" },
  { kind: "wrong-event", name: "Wrong event" },
  { kind: "refunded", name: "Refunded" },
  { kind: "not-found", name: "Made up" },
];
/** How long a good scan stays up before the camera is ready for the next person. */
const CLEAR_AFTER = 2400;

function LinkBar({ link, waiting }: { link: Link; waiting: number }) {
  if (link === "online") return null;
  const Glyph =
    link === "offline" ? CloudOff : link === "syncing" ? RefreshCw : Check;
  return (
    <p className="dr-link" data-link={link} role="status">
      <Glyph aria-hidden />
      {link === "offline"
        ? waiting
          ? `Offline. ${many(waiting, "scan")} saved on this phone`
          : "Offline. Keep scanning, it all still works"
        : link === "syncing"
          ? `Back online. Sending ${many(waiting, "scan")}`
          : "All caught up"}
    </p>
  );
}

export function Scanner() {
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
  const [picking, setPicking] = useState(show === "gate");
  const [mode, setMode] = useState<"camera" | "type" | "find">(
    show === "type" ? "type" : show === "search" ? "find" : "camera",
  );
  const [blocked, setBlocked] = useState(show === "denied");
  const [light, setLight] = useState(false);
  const [held, setHeld] = useState<Verdict>("valid");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState(params.get("q") ?? "");
  const d = useDoor(e, spot, show, hand && { hand: hand.id, phone });
  const { result, clear } = d;
  const known = !!hand;
  useLayoutEffect(() => {
    if (mine && !known) borrow(e.id);
  }, [mine, known, e.id]);

  // A good scan clears itself, so the next person can step up. Anything else waits for a tap.
  useEffect(() => {
    if (result?.verdict !== "valid" || show === "valid") return;
    const t = setTimeout(clear, CLEAR_AFTER);
    return () => clearTimeout(t);
  }, [result, show, clear]);

  const prefix = e.guests[0]?.code.split("-")[0] ?? "";
  const next = d.sample(held);
  const scanHeld = () => {
    if (held === "used") {
      const now = d.usedOnce();
      d.setSeen(now);
      d.scan(next, now);
    } else d.scan(next);
  };
  const submit = (x: FormEvent) => {
    x.preventDefault();
    if (typed.length < 4) return;
    d.scan(`${prefix}-${typed}`);
    setTyped("");
    setMode("camera");
  };
  const words = q.toLowerCase().trim();
  const isIn = (g: Guest) => !!d.was(g);
  const today = spot.day ?? doorDay(e);
  const places = [
    { name: "Gates", items: open.filter((x) => x.kind === "gate") },
    {
      name: "Sessions",
      items: open.filter((x) => x.kind === "session" && x.day === today),
    },
    { name: "Stands", items: open.filter((x) => x.kind === "stand") },
  ].filter((x) => x.items.length);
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

  // A PIN has to be typed on this phone first. TODO(backend): the server refuses a phone it didn't let in.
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

  if (result) {
    const Glyph = GLYPH[result.verdict];
    const group =
      spot.kind === "gate" && result.guest && result.verdict !== "not-found"
        ? crew(e, result.guest, d.day, d.seen)
        : null;
    const good = result.verdict === "valid";
    return (
      <main>
        <div
          className="dr dr-result"
          data-tone={
            spot.kind !== "gate" && result.verdict === "used"
              ? "warn"
              : TONE[result.verdict]
          }
          role="alert"
          onClickCapture={(x) => {
            if (d.fresh()) x.stopPropagation();
          }}
        >
          <button
            type="button"
            className="dr-tapaway"
            onClick={clear}
            aria-label="Next ticket"
            tabIndex={-1}
          />
          <div className="say">
            <Glyph aria-hidden className="glyph" />
            <h1>{result.say}</h1>
            {result.guest && <p className="who">{guestName(result.guest)}</p>}
            <p className="why">{result.why}</p>
            {group && (
              <p className="crew">
                {group.in} of {group.of} from this ticket{" "}
                {group.in === 1 ? "is" : "are"} in
              </p>
            )}
            {!result.guest && <p className="code">{result.code}</p>}
          </div>
          <div className="do">
            {good ? (
              <button type="button" className="dr-big soft" onClick={d.undo}>
                <Undo2 aria-hidden />
                Undo
              </button>
            ) : (
              <button
                type="button"
                className="dr-big soft"
                onClick={() => {
                  clear();
                  setMode("find");
                }}
              >
                <Search aria-hidden />
                Find name
              </button>
            )}
            <button type="button" className="dr-big" onClick={clear} autoFocus>
              Next ticket
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="dr" data-light={light ? "" : undefined}>
      <h1 className="sr-only">Scanner for {e.name}</h1>
      <header className="dr-top">
        <KitLink to={home} className="x">
          <span className="sr-only">Close the scanner</span>
          <X aria-hidden />
        </KitLink>
        <button
          type="button"
          className="gate"
          onClick={() => setPicking(true)}
          disabled={open.length < 2}
        >
          <b>{spot.name}</b>
          <small>
            {dayName(d.day)}, {e.name}
          </small>
        </button>
        {mode === "camera" && !blocked && (
          <button
            type="button"
            className="x"
            aria-pressed={light}
            aria-label="Torch"
            onClick={() => setLight(!light)}
          >
            <Flashlight aria-hidden />
          </button>
        )}
      </header>
      <LinkBar link={d.link} waiting={d.waiting} />

      {mode === "camera" && !blocked && (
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
      )}
      {mode === "camera" && blocked && (
        <div className="dr-note">
          <CameraOff aria-hidden className="big" />
          <h1>The camera is blocked</h1>
          <p>
            Open your browser’s settings for this page and allow the camera. You
            can type codes until then.
          </p>
          <button
            type="button"
            className="dr-big soft"
            onClick={() => setBlocked(false)}
          >
            Try the camera again
          </button>
        </div>
      )}
      {mode === "type" && (
        <form className="dr-type" onSubmit={submit}>
          <label htmlFor="code">The last four of their code</label>
          <div>
            <span>{prefix}-</span>
            <input
              id="code"
              value={typed}
              onChange={(x) =>
                setTyped(
                  x.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .replace(new RegExp(`^${prefix}(?=.{4})`), "")
                    .slice(0, 4),
                )
              }
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              enterKeyHint="go"
              placeholder="7K4Q"
            />
          </div>
          <button type="submit" className="dr-big" disabled={typed.length < 4}>
            Check this code
          </button>
        </form>
      )}
      {mode === "find" && (
        <div className="dr-find">
          <label className="sr-only" htmlFor="who">
            Name or email
          </label>
          <input
            id="who"
            type="search"
            value={q}
            onChange={(x) => setQ(x.target.value)}
            autoFocus
            placeholder="Name or email"
            autoComplete="off"
          />
          <ul>
            {found.map((g) => {
              const inAlready = isIn(g);
              return (
                <li key={g.code}>
                  <button
                    type="button"
                    onClick={() => {
                      d.scan(g.code);
                      setQ("");
                      setMode("camera");
                    }}
                  >
                    <span>
                      <b>{guestName(g)}</b>
                      <small>
                        {guestName(g).toLowerCase().includes(words) ||
                        g.code.toLowerCase().includes(words)
                          ? `${tierName(e, g.tier)}, ${g.code}`
                          : g.email}
                      </small>
                    </span>
                    <em data-in={inAlready ? "" : undefined}>
                      {spot.kind === "gate"
                        ? inAlready
                          ? "In"
                          : "Check in"
                        : inAlready
                          ? "Counted"
                          : "Count them"}
                    </em>
                  </button>
                </li>
              );
            })}
          </ul>
          {words.length > 1 && !found.length && (
            <p className="none">
              No one called “{q}” for {d.practice ? "that day" : "today"}. Check
              the spelling, or ask for the email they paid with.
            </p>
          )}
        </div>
      )}

      <footer className="dr-foot">
        {mode === "camera" && !blocked && (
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
        )}
        {mode === "camera" && (
          <div className="dr-count">
            <p>
              <b>{num(d.count)}</b>
              <span>
                {d.practice
                  ? "practice scans. These don’t count"
                  : spot.kind === "gate"
                    ? `of ${num(d.total)} in`
                    : spot.kind === "session"
                      ? "in this session"
                      : "visits so far"}
              </span>
            </p>
            {d.last && (
              <button type="button" onClick={d.undo}>
                <Undo2 aria-hidden />
                Undo {d.last.name.split(" ")[0]}
              </button>
            )}
          </div>
        )}
        <div className="dr-acts">
          {mode === "camera" ? (
            <>
              <button
                type="button"
                className="dr-big soft"
                onClick={() => setMode("type")}
              >
                <Keyboard aria-hidden />
                Type code
              </button>
              <button
                type="button"
                className="dr-big soft"
                onClick={() => setMode("find")}
              >
                <Search aria-hidden />
                Find name
              </button>
            </>
          ) : (
            <button
              type="button"
              className="dr-big soft"
              onClick={() => {
                setMode("camera");
                setTyped("");
              }}
            >
              Back to the camera
            </button>
          )}
        </div>
      </footer>

      <Sheet
        open={picking}
        onClose={() => setPicking(false)}
        title={
          places.length > 1
            ? "Where are you scanning?"
            : "Which gate are you on?"
        }
      >
        <div className="k-form gap-6!">
          {places.map((p) => (
            <div key={p.name} className="grid gap-3">
              {places.length > 1 && <span className="k-legend">{p.name}</span>}
              <PickOne
                label={p.name}
                value={spot.id}
                onPick={(id) => {
                  setAt(id);
                  d.forget();
                  setPicking(false);
                }}
                items={p.items.map((x) => ({
                  id: x.id,
                  title: x.name,
                  note: x.note || undefined,
                }))}
              />
            </div>
          ))}
        </div>
      </Sheet>
    </main>
  );
}
