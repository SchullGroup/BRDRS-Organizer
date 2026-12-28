import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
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
import { day as dayName, many, num, useShow, useTitle } from "../lib";
import { QR } from "../parts/bits";
import { useEv } from "../parts/useEv";
import { expected, guestName, tierName } from "../stats";
import type { Guest } from "../types";
import { crew, WORDS, type Verdict } from "./scan";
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
  const asked = params.get("gate");
  const [gate, setGate] = useState(
    asked && e.gates.includes(asked) ? asked : e.gates[0],
  );
  const [picking, setPicking] = useState(show === "gate");
  const [mode, setMode] = useState<"camera" | "type" | "find">(
    show === "type" ? "type" : show === "search" ? "find" : "camera",
  );
  const [blocked, setBlocked] = useState(show === "denied");
  const [light, setLight] = useState(false);
  const [held, setHeld] = useState<Verdict>("valid");
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState(params.get("q") ?? "");
  const d = useDoor(e, gate, show);
  const { result, clear } = d;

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
  const isIn = (g: Guest) => !!(d.seen[g.code] ?? g.in[d.day]);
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

  if (!e.guests.length)
    return (
      <div className="dr">
        <div className="dr-note">
          <Mascot mood="asleep" size={170} />
          <h1>No tickets to scan yet</h1>
          <p>
            Come back once people have bought. The scanner opens by itself with
            the list ready.
          </p>
          <KitLink className="dr-big" to={eventPath(e.id, "check-in")}>
            Back to check-in
          </KitLink>
        </div>
      </div>
    );

  if (result) {
    const Glyph = GLYPH[result.verdict];
    const group =
      result.guest && result.verdict !== "not-found"
        ? crew(e, result.guest, d.day, d.seen)
        : null;
    const good = result.verdict === "valid";
    return (
      <div
        className="dr dr-result"
        data-tone={TONE[result.verdict]}
        role="alert"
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
          <h1>{WORDS[result.verdict]}</h1>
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
    );
  }

  return (
    <div className="dr" data-light={light ? "" : undefined}>
      <header className="dr-top">
        <KitLink
          to={eventPath(e.id, "check-in")}
          className="x"
          aria-label="Close the scanner"
        >
          <X aria-hidden />
        </KitLink>
        <button type="button" className="gate" onClick={() => setPicking(true)}>
          <b>{gate}</b>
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
            Open your browser's settings for this page and allow the camera. You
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
              const inAlready = d.seen[g.code] ?? g.in[d.day];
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
                      {inAlready ? "In" : "Check in"}
                    </em>
                  </button>
                </li>
              );
            })}
          </ul>
          {words.length > 1 && !found.length && (
            <p className="none">
              No one called "{q}" for today. Check the spelling, or ask for the
              email they paid with.
            </p>
          )}
        </div>
      )}

      <footer className="dr-foot">
        {mode === "camera" && !blocked && (
          <div className="dr-try" role="group" aria-label="Practice tickets">
            {TRY.map((t) => (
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
                  ? "practice scans. These don't count"
                  : `of ${num(d.total)} in`}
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
        title="Which gate are you on?"
      >
        <PickOne
          label="Gate"
          value={gate}
          onPick={(g) => {
            setGate(g);
            setPicking(false);
          }}
          items={e.gates.map((g) => ({ id: g, title: g }))}
        />
      </Sheet>
    </div>
  );
}
