import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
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
import { KitLink } from "@/kit/link";
import { PickOne, Sheet } from "@/kit/kit";
import { day as dayName, many, num } from "../lib";
import type { Link } from "./liveDoor";
import type { Shown, Verdict } from "./scan";
import type { Spot } from "./spots";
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

export type Mode = "camera" | "type" | "find";
/** Someone who matches what was typed. */
export interface Found {
  key: string;
  name: string;
  note: string;
  isIn: boolean;
  /** Said instead of offering to let them in. */
  no?: string;
}

/** The scanner itself. The sample and the real one both look like this, and only differ in what's behind it. */
export function ScanScreen({
  event,
  home,
  spots,
  spot,
  onSpot,
  d,
  start,
  camera,
  blocked,
  torch,
  type,
  find,
  bar,
  tools,
  picking: pickingFirst,
}: {
  event: string;
  home: string;
  spots: Spot[];
  spot: Spot;
  onSpot: (id: string) => void;
  d: {
    day: string;
    practice: boolean;
    link: Link;
    waiting: number;
    count: number;
    total: number;
    result: Shown | null;
    last: string | null;
    /** Missing for someone who isn't allowed to. */
    undo?: () => void;
    clear: () => void;
    /** Just come up: a quick second press must not dismiss it, or undo it, before anyone has read it. */
    fresh: () => boolean;
    /** Stays up until they tap, for looking at it. */
    still?: boolean;
  };
  start: Mode;
  camera: ReactNode;
  /** Shown in place of a camera that can't be used. */
  blocked?: ReactNode;
  torch?: { on: boolean; flip: () => void };
  type: {
    label: string;
    before: string;
    /** The shortest and the longest a code can be. */
    from: number;
    length: number;
    hint: string;
    onCode: (code: string) => void;
  };
  find: {
    q: string;
    onQ: (q: string) => void;
    label: string;
    /** Null while it's looking. */
    found: Found[] | null;
    onPick: (key: string) => void;
    none: string;
  };
  /** Said across the top, in place of how the signal is. */
  bar?: ReactNode;
  tools?: ReactNode;
  picking?: boolean;
}) {
  const [mode, setMode] = useState<Mode>(start);
  const [picking, setPicking] = useState(!!pickingFirst);
  const [typed, setTyped] = useState("");
  const { result, clear, still } = d;

  // A good scan clears itself, so the next person can step up. Anything else waits for a tap.
  useEffect(() => {
    if (result?.verdict !== "valid" || still) return;
    const t = setTimeout(clear, CLEAR_AFTER);
    return () => clearTimeout(t);
  }, [result, still, clear]);

  const submit = (x: FormEvent) => {
    x.preventDefault();
    if (typed.length < type.from) return;
    type.onCode(typed);
    setTyped("");
    setMode("camera");
  };
  const words = find.q.trim();
  const today = spot.day ?? d.day;
  const places = [
    { name: "Gates", items: spots.filter((x) => x.kind === "gate") },
    {
      name: "Sessions",
      items: spots.filter((x) => x.kind === "session" && x.day === today),
    },
    { name: "Stands", items: spots.filter((x) => x.kind === "stand") },
  ].filter((x) => x.items.length);

  if (result) {
    const Glyph = GLYPH[result.verdict];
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
            {result.name && <p className="who">{result.name}</p>}
            <p className="why">{result.why}</p>
            {result.group && (
              <p className="crew">
                {result.group.in} of {result.group.of} from this ticket{" "}
                {result.group.in === 1 ? "is" : "are"} in
              </p>
            )}
            {!result.name && <p className="code">{result.code}</p>}
          </div>
          <div className="do">
            {result.verdict !== "valid" ? (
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
            ) : (
              d.undo && (
                <button type="button" className="dr-big soft" onClick={d.undo}>
                  <Undo2 aria-hidden />
                  Undo
                </button>
              )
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
    <main className="dr" data-light={torch?.on ? "" : undefined}>
      <h1 className="sr-only">Scanner for {event}</h1>
      <header className="dr-top">
        <KitLink to={home} className="x">
          <span className="sr-only">Close the scanner</span>
          <X aria-hidden />
        </KitLink>
        <button
          type="button"
          className="gate"
          onClick={() => setPicking(true)}
          disabled={spots.length < 2}
        >
          <b>{spot.name}</b>
          <small>
            {dayName(d.day)}, {event}
          </small>
        </button>
        {mode === "camera" && !blocked && torch && (
          <button
            type="button"
            className="x"
            aria-pressed={torch.on}
            aria-label="Torch"
            onClick={torch.flip}
          >
            <Flashlight aria-hidden />
          </button>
        )}
      </header>
      {bar || <LinkBar link={d.link} waiting={d.waiting} />}

      {mode === "camera" && (blocked || camera)}
      {mode === "type" && (
        <form className="dr-type" onSubmit={submit}>
          <label htmlFor="code">{type.label}</label>
          <div data-long={type.length > 4 ? "" : undefined}>
            {type.before && <span>{type.before}</span>}
            <input
              id="code"
              value={typed}
              onChange={(x) =>
                setTyped(
                  x.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9]/g, "")
                    .replace(
                      new RegExp(`^${type.before.slice(0, -1)}(?=.{4})`),
                      "",
                    )
                    .slice(0, type.length),
                )
              }
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              enterKeyHint="go"
              placeholder={type.hint}
            />
          </div>
          <button
            type="submit"
            className="dr-big"
            disabled={typed.length < type.from}
          >
            Check this code
          </button>
        </form>
      )}
      {mode === "find" && (
        <div className="dr-find">
          <label className="sr-only" htmlFor="who">
            {find.label}
          </label>
          <input
            id="who"
            type="search"
            value={find.q}
            onChange={(x) => find.onQ(x.target.value)}
            autoFocus
            placeholder={find.label}
            autoComplete="off"
          />
          <ul>
            {find.found?.map((g) => (
              <li key={g.key}>
                <button
                  type="button"
                  onClick={() => {
                    find.onPick(g.key);
                    find.onQ("");
                    setMode("camera");
                  }}
                >
                  <span>
                    <b>{g.name}</b>
                    <small>{g.note}</small>
                  </span>
                  <em data-in={g.isIn ? "" : undefined}>
                    {g.no ??
                      (spot.kind === "gate"
                        ? g.isIn
                          ? "In"
                          : "Check in"
                        : g.isIn
                          ? "Counted"
                          : "Count them")}
                  </em>
                </button>
              </li>
            ))}
          </ul>
          {words.length > 1 && find.found?.length === 0 && (
            <p className="none">{find.none}</p>
          )}
        </div>
      )}

      <footer className="dr-foot">
        {mode === "camera" && !blocked && tools}
        {mode === "camera" && (
          <div className="dr-count">
            <p>
              <b>{num(d.count)}</b>
              <span>
                {d.practice
                  ? `practice ${d.count === 1 ? "scan. This doesn’t" : "scans. These don’t"} count`
                  : spot.kind === "gate"
                    ? `of ${num(d.total)} in`
                    : spot.kind === "session"
                      ? "in this session"
                      : "visits so far"}
              </span>
            </p>
            {d.last && d.undo && (
              <button type="button" onClick={d.undo}>
                <Undo2 aria-hidden />
                Undo {d.last.split(" ")[0]}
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
                  onSpot(id);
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
