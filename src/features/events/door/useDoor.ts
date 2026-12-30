import { useCallback, useEffect, useRef, useState } from "react";
import { NOW, TODAY } from "../lib";
import { doorDay, expected, inside } from "../stats";
import { checkIn, undoCheckIn, undoVisit, useEvents, visit } from "../store";
import type { Ev, Guest } from "../types";
import { tally, type Who } from "./pins";
import { look, type Result, type Seen, type Verdict } from "./scan";
import { stamp, visits, type Spot } from "./spots";

export type Link = "online" | "offline" | "syncing" | "synced";
interface Last {
  code: string;
  name: string;
}
const NOBODY: Seen = {};

/** Everything the scanner knows. Before the event it runs as practice, and nothing it scans counts. */
export function useDoor(e: Ev, spot: Spot, show: string | null, who?: Who) {
  const events = useEvents();
  const day = spot.day ?? doorDay(e);
  const practice = day !== TODAY;
  // Gates share one list: a ticket let in at one is used at all of them. Sessions and stands each keep their own.
  const key = spot.kind === "gate" ? "gates" : spot.id;
  const [all, setAll] = useState<Record<string, Seen>>({});
  const seen = all[key] ?? NOBODY;
  const setSeen = (next: Seen) => setAll((x) => ({ ...x, [key]: next }));
  const [link, setLink] = useState<Link>(
    show === "offline" || show === "syncing" ? show : "online",
  );
  const [waiting, setWaiting] = useState(
    show === "offline" || show === "syncing" ? 3 : 0,
  );
  const [last, setLast] = useState<Last | null>(null);
  const [result, setResult] = useState<Result | null>(() => {
    const kinds: Verdict[] = [
      "valid",
      "used",
      "wrong-day",
      "wrong-event",
      "refunded",
      "not-found",
    ];
    const kind = kinds.find((k) => k === show);
    return kind
      ? look(
          e,
          events,
          sample(kind, {}),
          day,
          kind === "used" ? usedOnce({}) : {},
          spot,
        )
      : null;
  });
  const syncing = useRef(0);
  const shown = useRef(-Infinity);

  function usedOnce(from: Seen): Seen {
    const g = e.guests.find((x) => x.state === "valid" && x.name);
    return !g || e.guests.some((x) => stamp(e, spot, x, day))
      ? from
      : { ...from, [g.code]: { at: NOW, gate: spot.name } };
  }
  /** A ticket of each kind to hold up to the practice camera. */
  function sampleOf(kind: Verdict, now: Seen): string | undefined {
    const ok = (g: Guest) =>
      g.state === "valid" &&
      !!g.name &&
      !!e.tiers.find((t) => t.id === g.tier)?.days.includes(day);
    const other = events.find((x) => x.id !== e.id && x.guests.length > 0);
    const find: Record<Verdict, () => string | undefined> = {
      valid: () =>
        e.guests.find((g) => ok(g) && !stamp(e, spot, g, day) && !now[g.code])
          ?.code,
      used: () =>
        Object.keys(now)[0] ??
        e.guests.find((g) => g.name && stamp(e, spot, g, day))?.code ??
        e.guests.find(ok)?.code,
      "wrong-day": () =>
        e.guests.find((g) => g.state === "valid" && g.name && !ok(g))?.code,
      "wrong-event": () => other?.guests[0]?.code,
      refunded: () => e.guests.find((g) => g.state === "refunded")?.code,
      "not-found": () => "NOT-A1B2",
    };
    return find[kind]();
  }
  function sample(kind: Verdict, now: Seen) {
    return sampleOf(kind, now) ?? "NOT-A1B2";
  }

  const scan = (code: string, now = seen) => {
    const r = look(e, events, code, day, now, spot);
    setResult(r);
    shown.current = performance.now();
    navigator.vibrate?.(r.verdict === "valid" ? 60 : [90, 60, 90]);
    if (r.verdict !== "valid") return;
    if (practice) setSeen({ ...now, [r.code]: { at: NOW, gate: spot.name } });
    else if (spot.kind === "gate") checkIn(e.id, r.code, day, spot.name, NOW);
    else visit(e.id, spot.id, r.code, NOW);
    if (!practice && who) tally(e.id, who, 1);
    setLast({ code: r.code, name: r.guest?.name ?? r.code });
    if (link === "offline") setWaiting((n) => n + 1);
  };
  const undo = () => {
    if (!last) return;
    if (practice)
      setSeen(
        Object.fromEntries(
          Object.entries(seen).filter(([c]) => c !== last.code),
        ),
      );
    else if (spot.kind === "gate") undoCheckIn(e.id, last.code, day);
    else undoVisit(e.id, spot.id, last.code);
    if (!practice && who) tally(e.id, who, -1);
    if (link === "offline") setWaiting((n) => Math.max(0, n - 1));
    setLast(null);
    setResult(null);
  };

  const send = useCallback(() => {
    clearTimeout(syncing.current);
    // TODO(backend): send the scans saved on this phone, then fetch the ones from other gates.
    syncing.current = window.setTimeout(() => {
      setLink("synced");
      setWaiting(0);
      syncing.current = window.setTimeout(() => setLink("online"), 2600);
    }, 1600);
  }, []);
  const goOnline = useCallback(() => {
    setLink("syncing");
    send();
  }, [send]);
  const goOffline = useCallback(() => {
    clearTimeout(syncing.current);
    setLink("offline");
  }, []);
  useEffect(() => {
    if (show === "syncing") send();
    addEventListener("online", goOnline);
    addEventListener("offline", goOffline);
    return () => {
      removeEventListener("online", goOnline);
      removeEventListener("offline", goOffline);
      clearTimeout(syncing.current);
    };
  }, [show, send, goOnline, goOffline]);

  const clear = useCallback(() => setResult(null), []);
  /** Just come up: a quick second press must not dismiss it, or undo it, before anyone has read it. */
  const fresh = () => performance.now() - shown.current < 600;
  const total = expected(e, day).length;
  const count = practice
    ? Object.keys(seen).length
    : spot.kind === "gate"
      ? inside(e, day).length
      : visits(e, spot);
  const was = (g: Guest) => seen[g.code] ?? stamp(e, spot, g, day);
  /** Moving to another door: Undo mustn't reach back to the last one. */
  const forget = () => {
    setLast(null);
    setResult(null);
  };
  return {
    day,
    practice,
    seen,
    was,
    forget,
    link,
    waiting,
    last,
    result,
    count,
    total,
    scan,
    undo,
    goOnline,
    goOffline,
    clear,
    fresh,
    /** A one-day event has no wrong-day tickets to practise with, for example. */
    has: (k: Verdict) => sampleOf(k, seen) !== undefined,
    sample: (k: Verdict) => sample(k, seen),
    usedOnce: () => usedOnce(seen),
    setSeen,
  };
}
