import { useCallback, useEffect, useRef, useState } from "react";
import { eventDays, NOW, TODAY } from "../lib";
import { doorDay, expected, inside } from "../stats";
import { checkIn, undoCheckIn, useEvents } from "../store";
import type { Ev, Guest } from "../types";
import { look, type Result, type Seen, type Verdict } from "./scan";

export type Link = "online" | "offline" | "syncing" | "synced";
interface Last {
  code: string;
  name: string;
}

/** Everything the scanner knows. Before the event it runs as practice, and nothing it scans counts. */
export function useDoor(e: Ev, gate: string, show: string | null) {
  const events = useEvents();
  const day = doorDay(e);
  const practice = !eventDays(e).includes(TODAY);
  const [seen, setSeen] = useState<Seen>({});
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
        )
      : null;
  });
  const syncing = useRef(0);

  function usedOnce(from: Seen): Seen {
    const g = e.guests.find((x) => x.state === "valid" && x.name);
    return !g || e.guests.some((x) => x.in[day])
      ? from
      : { ...from, [g.code]: { at: NOW, gate } };
  }
  /** A ticket of each kind to hold up to the practice camera. */
  function sample(kind: Verdict, now: Seen): string {
    const ok = (g: Guest) =>
      g.state === "valid" &&
      !!g.name &&
      !!e.tiers.find((t) => t.id === g.tier)?.days.includes(day);
    const other = events.find((x) => x.id !== e.id && x.guests.length > 0);
    const find: Record<Verdict, () => string | undefined> = {
      valid: () =>
        e.guests.find((g) => ok(g) && !g.in[day] && !now[g.code])?.code,
      used: () =>
        Object.keys(now)[0] ??
        e.guests.find((g) => g.name && g.in[day])?.code ??
        e.guests.find(ok)?.code,
      "wrong-day": () =>
        e.guests.find((g) => g.state === "valid" && g.name && !ok(g))?.code,
      "wrong-event": () => other?.guests[0]?.code,
      refunded: () => e.guests.find((g) => g.state === "refunded")?.code,
      "not-found": () => "NOT-A1B2",
    };
    return find[kind]() ?? "NOT-A1B2";
  }

  const scan = (code: string, now = seen) => {
    const r = look(e, events, code, day, now);
    setResult(r);
    navigator.vibrate?.(r.verdict === "valid" ? 60 : [90, 60, 90]);
    if (r.verdict !== "valid") return;
    if (practice) setSeen((s) => ({ ...s, [r.code]: { at: NOW, gate } }));
    else checkIn(e.id, r.code, day, gate, NOW);
    setLast({ code: r.code, name: r.guest?.name ?? r.code });
    if (link === "offline") setWaiting((n) => n + 1);
  };
  const undo = () => {
    if (!last) return;
    if (practice)
      setSeen((s) =>
        Object.fromEntries(Object.entries(s).filter(([c]) => c !== last.code)),
      );
    else undoCheckIn(e.id, last.code, day);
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
  const total = expected(e, day).length;
  const count = practice ? Object.keys(seen).length : inside(e, day).length;
  return {
    day,
    practice,
    seen,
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
    sample: (k: Verdict) => sample(k, seen),
    usedOnce: () => usedOnce(seen),
    setSeen,
  };
}
