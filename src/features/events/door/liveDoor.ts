/* A real scanner's brain. With signal it asks the backend about every ticket, so two phones can't both let one in. Without,
   it answers from the list on the phone, saves what it did, and hands that in once there's signal again. */
import { toast } from "@/kit/toast";
import { ApiError, errorMessage } from "@/services/api/client";
import { clock } from "../lib";
import { drop, keep, kept, sweep } from "./kept";
import { asPhone, letGo, noSignal, type Ask, type Held } from "./pass";
import { saying, type Shown, type Verdict } from "./scan";
import type { Spot, Stamp } from "./spots";

export type Link = "online" | "offline" | "syncing" | "synced";

/** A ticket, as the backend lists it for the door. */
export interface Row {
  /** What the code turns into. Works in place of the code. */
  hash: string;
  name: string | null;
  tier: string | null;
  days: string[];
  state: "valid" | "refunded";
  /** When they came in, by event day. */
  in: Record<string, Stamp>;
  /** When they were at each session and stand. */
  went: Record<string, string>;
  /** Shared by the tickets that let in one group. */
  group?: string | null;
}
interface List {
  salt: string;
  /** The event day it is now. Null while it's practice. */
  day: string | null;
  tickets: Map<string, Row>;
  /** What other phones did is in it up to here. */
  since: string;
}
/** One scan by one phone. `time` is the hour and minute at the venue. */
interface Scan {
  hash: string;
  spot: string;
  day: string;
  time: string | null;
}
/** Made without signal, waiting to be handed in. */
interface Saved extends Scan {
  id: string;
  at: string;
  name: string | null;
}
interface Last extends Saved {
  practice: boolean;
}
export interface Snap {
  list: List | null;
  link: Link;
  waiting: Saved[];
  /** Practice scans, which only this phone knows about. */
  tried: Record<string, Stamp>;
  busy: boolean;
  result: Shown | null;
  last: Last | null;
  /** Let in without signal when they shouldn't have been. */
  wrong: { id: string; name: string | null; why: string }[];
  /** Turned off, run out or taken off the door. `lost` is how many saved scans were turned away too. */
  ended: { code: string | null; until?: string; lost: number } | null;
}
export interface Answer {
  verdict: Verdict;
  why: string;
  practice: boolean;
  was: Stamp | null;
  guest:
    | (Pick<Row, "hash" | "name" | "tier" | "days"> & {
        group: Shown["group"];
      })
    | null;
}
interface Told {
  id: string;
  ok: boolean;
  verdict: Verdict | "practice" | "ended";
  name: string | null;
  was: Stamp | null;
}

const OFTEN = 15_000;
const SOON = 5000;
/** The backend takes this many at once. */
const MOST = 500;
/** New tickets and refunds only show up when the whole list is fetched again. */
const WHOLE = 10 * 60_000;
const START: Snap = {
  list: null,
  link: "online",
  waiting: [],
  tried: {},
  busy: false,
  result: null,
  last: null,
  wrong: [],
  ended: null,
};

const isGate = (spot: string) => !/^(session|stand):/.test(spot);
/** A ticket let in at one gate is used at all of them. Sessions and stands each count for themselves. */
const keyOf = (hash: string, spot: string) =>
  `${isGate(spot) ? "gates" : spot} ${hash}`;
async function hashOf(salt: string, code: string) {
  const text = new TextEncoder().encode(`${salt}:${code}`);
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", text));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const stampOf = (t: Row, spot: string, day: string) =>
  isGate(spot)
    ? t.in[day]
    : t.went[spot]
      ? { at: t.went[spot], gate: spot }
      : undefined;
const without = <T>(all: Record<string, T>, key: string) =>
  Object.fromEntries(Object.entries(all).filter(([k]) => k !== key));
/** The ticket with a scan put on it, or taken off when it has no time. */
function marked(t: Row, { spot, day, time }: Scan): Row {
  if (isGate(spot)) {
    return {
      ...t,
      in: time
        ? { ...t.in, [day]: { at: time, gate: spot } }
        : without(t.in, day),
    };
  }
  return {
    ...t,
    went: time ? { ...t.went, [spot]: time } : without(t.went, spot),
  };
}
/** Why someone let in without signal shouldn't have been. */
const late = ({ verdict, was }: Told) =>
  verdict === "used" && was
    ? `Already in at ${clock(was.at)}${isGate(was.gate) ? `, ${was.gate}` : ""}`
    : verdict === "refunded"
      ? "Their ticket was refunded"
      : verdict === "wrong-day"
        ? "Their ticket is for another day"
        : verdict === "ended"
          ? "Scanned after this phone’s time on the door was up"
          : "There’s no ticket with this code";

/** Hands in what was saved without signal, a place at a time. `told` hears which arrived, and which shouldn't have been let in. */
async function sendSaved(
  ask: Ask,
  all: Saved[],
  told: (done: Set<string>, wrong: Snap["wrong"]) => void,
) {
  for (const spot of new Set(all.map((s) => s.spot))) {
    const here = all.filter((s) => s.spot === spot);
    for (let i = 0; i < here.length; i += MOST) {
      const some = here.slice(i, i + MOST);
      const done = new Set(some.map((s) => s.id));
      try {
        const said = await ask<Told[]>("POST", "/offline", {
          body: {
            spot,
            scans: some.map(({ id, hash, at }) => ({ id, hash, at })),
          },
          patience: 30_000,
        });
        told(
          done,
          said
            .filter((t) => !t.ok && t.verdict !== "practice")
            .map((t) => ({ id: t.id, name: t.name, why: late(t) })),
        );
      } catch (error) {
        if (!(error instanceof ApiError && error.code === "NOT_YOUR_SPOT"))
          throw error;
        // They were moved before there was signal to send it. It won't be taken from here any more.
        told(
          done,
          some.map((s) => ({
            id: s.id,
            name: s.name,
            why: "This phone was moved to another place before we could save it",
          })),
        );
      }
    }
  }
}
/** Lets go of a pass that's finished with. Anything it let in without signal is sent first, and it fails if that can't be. */
export async function leave({ event, phone, session }: Held) {
  const waiting = (await kept<Saved[]>(`${phone}/queue`)) ?? [];
  try {
    await sendSaved(asPhone(session), waiting, () => {});
  } catch (error) {
    if (noSignal(error)) throw error;
  }
  await Promise.all([drop(`${phone}/list`), drop(`${phone}/queue`)]);
  letGo(event.id);
}

export type LiveDoor = ReturnType<typeof liveDoor>;
export function liveDoor({
  ask,
  who,
  now,
  next,
  moved,
}: {
  ask: Ask;
  /** Whose list this is, so two people on one computer don't share one. */
  who: string;
  /** The day and time at the venue. */
  now: () => string;
  /** The day it's practice for, when the event isn't on. */
  next: string;
  /** The place this phone scans was changed. */
  moved?: () => void;
}) {
  let snap = START;
  const heard = new Set<() => void>();
  const set = (to: Partial<Snap>) => {
    snap = { ...snap, ...to };
    heard.forEach((f) => f());
  };
  const dayAt = (spot: Spot) => spot.day ?? snap.list?.day ?? next;
  const practice = (spot: Spot) =>
    !snap.list?.day || (!!spot.day && spot.day !== snap.list.day);
  const mark = (scans: Scan[]) => {
    if (!snap.list || !scans.length) return;
    const tickets = new Map(snap.list.tickets);
    for (const s of scans) {
      const t = tickets.get(s.hash);
      if (t) tickets.set(s.hash, marked(t, s));
    }
    set({ list: { ...snap.list, tickets } });
  };
  const save = (waiting: Saved[]) => {
    set({ waiting });
    void (waiting.length
      ? keep(`${who}/queue`, waiting)
      : drop(`${who}/queue`));
  };
  const clear = () => {
    void drop(`${who}/list`);
    void drop(`${who}/queue`);
  };

  /* ---------- Keeping up ---------- */
  let fetched = 0;
  let timer = 0;
  let running = false;
  let loaded = false;
  let turn: Promise<void> | null = null;

  async function load() {
    // The backend's own clock, from before the list was read, so nothing scanned meanwhile is missed.
    const { at: since } = await ask<{ at: string }>("GET", "/scans", {
      query: { since: new Date().toISOString() },
    });
    const tickets = new Map<string, Row>();
    let page: Omit<List, "tickets"> & { tickets: Row[]; next: string | null };
    let after = "";
    do {
      page = await ask("GET", "/list", { query: { after }, patience: 30_000 });
      page.tickets.forEach((t) => tickets.set(t.hash, t));
      after = page.next ?? "";
    } while (after);
    set({ list: { salt: page.salt, day: page.day, tickets, since } });
    mark(snap.waiting);
    fetched = Date.now();
    void keep(`${who}/list`, snap.list);
  }
  async function hear() {
    if (!snap.list) return;
    const news = await ask<{
      at: string;
      scans: (Omit<Scan, "time"> & { at: string; undone: boolean })[];
    }>("GET", "/scans", { query: { since: snap.list.since } });
    mark(news.scans.map((s) => ({ ...s, time: s.undone ? null : s.at })));
    set({ list: { ...snap.list, since: news.at } });
    if (news.scans.length) void keep(`${who}/list`, snap.list);
  }
  const handIn = () =>
    sendSaved(ask, snap.waiting, (done, wrong) => {
      save(snap.waiting.filter((w) => !done.has(w.id)));
      if (wrong.length) set({ wrong: [...snap.wrong, ...wrong] });
    });
  async function keepUp() {
    const away = snap.link === "offline";
    try {
      if (snap.waiting.length) {
        set({ link: "syncing" });
        await handIn();
        set({ link: "synced" });
      }
      if (snap.ended) return;
      await (Date.now() - fetched > WHOLE ? load() : hear());
      if (!away && snap.link !== "synced") return;
      set({ link: "synced" });
      setTimeout(() => snap.link === "synced" && set({ link: "online" }), 2600);
    } catch (error) {
      failed(error, true);
    }
  }
  const tick = () => {
    clearTimeout(timer);
    turn ??= keepUp().finally(() => {
      turn = null;
      if (snap.ended && (!snap.waiting.length || snap.ended.lost))
        return clear();
      if (running) later();
    });
    return turn;
  };
  const later = () => {
    clearTimeout(timer);
    timer = window.setTimeout(
      tick,
      snap.link === "offline" || snap.ended ? SOON : OFTEN,
    );
  };
  /**
   * Not a word from the backend, or it says this phone has finished here, or it said no to this one thing. `quiet` when
   * nobody pressed anything.
   */
  function failed(error: unknown, quiet = false) {
    set({ busy: false });
    if (noSignal(error)) {
      set({ link: "offline" });
      return later();
    }
    const { status, code, facts } = error as ApiError;
    // Signed out, which the page around this deals with. Anything saved is still here when they're back.
    if (status === 401 && code !== "DOOR_CLOSED") return;
    if (code === "NOT_YOUR_SPOT") moved?.();
    else if ([401, 403, 404].includes(status)) {
      // Even what was saved is refused now.
      const lost = snap.link === "syncing" ? snap.waiting.length : 0;
      set({
        result: null,
        ended: {
          code: snap.ended?.code ?? code,
          until: snap.ended?.until ?? (facts.until as string | undefined),
          lost,
        },
      });
      return void tick();
    }
    if (!quiet) toast(errorMessage(error, "That didn’t work. Try again"));
  }

  /* ---------- Scanning ---------- */
  /** What this phone makes of a ticket on its own. */
  function judge(hash: string, spot: Spot, day: string): Answer {
    const t = snap.list?.tickets.get(hash);
    const was = t && stampOf(t, spot.id, day);
    const verdict = !t
      ? "not-found"
      : t.state === "refunded"
        ? "refunded"
        : !t.days.includes(day)
          ? "wrong-day"
          : was
            ? "used"
            : "valid";
    const group =
      t?.group && spot.kind === "gate"
        ? [...(snap.list?.tickets.values() ?? [])].filter(
            (x) => x.group === t.group && x.state === "valid",
          )
        : [];
    const inside = group.filter((x) => x.in[day]).length;
    return {
      verdict,
      why: "",
      practice: practice(spot),
      was: was ?? null,
      guest: t
        ? {
            ...t,
            group:
              group.length > 1
                ? {
                    of: group.length,
                    in: inside + Number(verdict === "valid"),
                  }
                : null,
          }
        : null,
    };
  }
  async function scan(typed: string, spot: Spot) {
    if (snap.busy || snap.ended || !snap.list) return;
    set({ busy: true });
    // Someone found by name comes with their hash. A code from the camera or the keyboard doesn't.
    const found = snap.list.tickets.has(typed);
    const code = found ? typed : typed.trim().toUpperCase();
    const hash = found ? typed : await hashOf(snap.list.salt, code);
    const key = keyOf(hash, spot.id);
    const mine: Saved = {
      id: crypto.randomUUID(),
      hash,
      at: new Date().toISOString(),
      time: now().slice(11, 16),
      spot: spot.id,
      day: dayAt(spot),
      name: snap.list.tickets.get(hash)?.name ?? null,
    };
    let a: Answer | null = null;
    // Let in here a moment ago and not handed in yet, so the backend can't know.
    const unsent = snap.waiting.some((s) => keyOf(s.hash, s.spot) === key);
    if (snap.link !== "offline" && !unsent)
      try {
        a = await ask("POST", "/scan", {
          body: { id: mine.id, code, spot: spot.id },
        });
      } catch (error) {
        if (!noSignal(error)) return failed(error);
        set({ link: "offline" });
        later();
      }
    const alone = !a;
    a ??= judge(hash, spot, mine.day);
    const tried = snap.tried[key];
    if (a.practice && a.verdict === "valid" && tried)
      a = { ...a, verdict: "used", was: tried };
    if (a.verdict === "valid") {
      if (a.practice)
        set({
          tried: {
            ...snap.tried,
            [key]: { at: mine.time ?? "", gate: spot.name },
          },
        });
      else mark([mine]);
      // Even in practice: if the day has started since this phone last heard, it counts.
      if (alone) save([...snap.waiting, mine]);
      set({
        last: {
          ...mine,
          name: a.guest?.name ?? mine.name,
          practice: a.practice,
        },
      });
    } else if (a.verdict === "used" && a.was && !a.practice)
      mark([{ ...mine, time: a.was.at }]);
    navigator.vibrate?.(a.verdict === "valid" ? 60 : [90, 60, 90]);
    const { say, why } = saying(a.verdict, spot, {
      was: a.was ?? undefined,
      days: a.guest?.days,
      tier: a.guest?.tier ?? "",
    });
    set({
      busy: false,
      result: {
        verdict: a.verdict,
        code: found ? "" : code.slice(0, 24),
        name: a.guest && (a.guest.name ?? "No name yet"),
        say,
        // Only the backend knows the name of another event.
        why: a.verdict === "wrong-event" ? a.why : why,
        group: a.guest?.group ?? null,
      },
    });
    // The event's day has started or ended since the list was fetched.
    if (!alone && a.practice !== practice(spot)) {
      fetched = 0;
      void tick();
    }
  }

  async function undo() {
    const { last } = snap;
    if (!last || snap.busy) return;
    set({ busy: true });
    // It may be on its way in at this very moment.
    await turn;
    if (snap.waiting.some((s) => s.id === last.id))
      save(snap.waiting.filter((s) => s.id !== last.id));
    else if (!last.practice)
      try {
        await ask("POST", "/undo", {
          body: { code: last.hash, spot: last.spot, day: last.day },
        });
      } catch (error) {
        set({ busy: false });
        return toast(
          noSignal(error)
            ? "There’s no signal, so that can’t be undone yet. Try again in a moment"
            : errorMessage(error, "That didn’t undo. Try again"),
        );
      }
    if (last.practice)
      set({ tried: without(snap.tried, keyOf(last.hash, last.spot)) });
    else mark([{ ...last, time: null }]);
    set({ busy: false, last: null, result: null });
  }

  /** By name, email or order number. Without signal, by name alone. */
  async function find(q: string): Promise<Row[]> {
    if (snap.link !== "offline")
      try {
        return await ask("GET", "/search", { query: { q } });
      } catch (error) {
        failed(error);
        if (!noSignal(error)) return [];
      }
    const words = q.toLowerCase();
    return [...(snap.list?.tickets.values() ?? [])]
      .filter((t) => t.name?.toLowerCase().includes(words))
      .slice(0, 30);
  }

  const back = () => document.visibilityState === "visible" && void tick();
  const cut = () => {
    set({ link: "offline" });
    later();
  };
  return {
    read: () => snap,
    watch: (f: () => void) => {
      heard.add(f);
      return () => {
        heard.delete(f);
      };
    },
    scan,
    undo,
    find,
    dayAt,
    practice,
    clear: () => set({ result: null }),
    /** Moving to another door: Undo mustn't reach back to the last one. */
    forget: () => set({ last: null, result: null }),
    sawWrong: () => set({ wrong: [] }),
    /** Its time is up, and this phone can tell without asking. */
    end(code: string, until: string) {
      set({ ended: { code, until, lost: 0 }, result: null });
      void tick();
    },
    async start() {
      running = true;
      addEventListener("online", tick);
      addEventListener("offline", cut);
      document.addEventListener("visibilitychange", back);
      await sweep();
      const [list, waiting] = await Promise.all([
        kept<List>(`${who}/list`),
        kept<Saved[]>(`${who}/queue`),
      ]);
      if (!snap.list && list) set({ list });
      if (!snap.waiting.length && waiting) set({ waiting });
      mark(snap.waiting);
      loaded = true;
      await tick();
    },
    /** `done` when they won't need the list again. Anything not handed in yet stays, and so does what hasn't been looked at. */
    stop(done: boolean) {
      running = false;
      clearTimeout(timer);
      removeEventListener("online", tick);
      removeEventListener("offline", cut);
      document.removeEventListener("visibilitychange", back);
      if (done && loaded && !snap.waiting.length) clear();
    },
  };
}
