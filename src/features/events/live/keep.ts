/* Keeps the store in step with the backend: what a page needs, when to ask again, and what went wrong. */
import { useCallback, useEffect, useState } from "react";
import { LIVE } from "@/config/env";
import { ApiError } from "@/services/api/client";
import { getSession, subscribeSession } from "@/services/session";
import {
  findEvent,
  forget,
  gotOf,
  put,
  putList,
  putPart,
  refreshWith,
  useEvent,
  useGot,
  useListed,
} from "../store";
import type { Ev } from "../types";
import { fetchEvent, fetchList, PARTS, type Part } from "./load";
import { may, type Can } from "./may";

/** The long lists each page shows. Everything else comes with the event. */
const WANTS: Record<string, Part[]> = {
  "": ["costumes"],
  costumes: ["costumes"],
  tickets: ["waiting", "orders"],
  merch: ["bought"],
  marketing: ["marketing"],
  attendees: ["guests", "orders"],
  orders: ["orders", "guests"],
  payouts: ["payouts"],
  badges: ["guests"],
};
const NEEDS: Record<Part, Can> = {
  orders: "people",
  guests: "people",
  waiting: "people",
  sales: "see",
  marketing: "see",
  payouts: "payouts",
  bought: "people",
  costumes: "people",
};

/** Only the newest answer counts, so a slow one can't put back what has since changed. */
const turn = new Map<string, number>();
async function newest<T>(
  key: string,
  ask: () => Promise<T>,
  keep: (found: T) => void,
) {
  const mine = (turn.get(key) ?? 0) + 1;
  turn.set(key, mine);
  const found = await ask();
  if (turn.get(key) === mine) keep(found);
}
export const loadList = () => newest("list", fetchList, putList);
const loadEvent = (id: string) => newest(id, () => fetchEvent(id), put);
export const loadPart = (id: string, part: Part) =>
  newest(
    `${id}/${part}`,
    (): Promise<Partial<Ev>> => PARTS[part](id),
    (found) => putPart(id, part, found),
  );

/** Everything a page shows. The figures come with every page, because most of them quote one. */
const partsFor = (id: string, section: string) => {
  const e = findEvent(id);
  return e
    ? [...(WANTS[section] ?? []), "sales" as const].filter(
        (p) => may(e, NEEDS[p]) && (p !== "costumes" || e.mas),
      )
    : [];
};
async function load(id: string, section: string) {
  await loadEvent(id);
  await Promise.all(partsFor(id, section).map((p) => loadPart(id, p)));
}
refreshWith((id, lists) =>
  Promise.all([
    loadEvent(id),
    ...lists.filter((p) => gotOf(id).includes(p)).map((p) => loadPart(id, p)),
  ]),
);

if (LIVE) {
  let who = getSession()?.user.id;
  subscribeSession(() => {
    const now = getSession()?.user.id;
    if (now === who) return;
    who = now;
    turn.forEach((n, key) => turn.set(key, n + 1));
    forget();
  });
}

export type Going = "loading" | "ready" | "gone" | "refused" | "failed";
const wrong = (error: unknown): Going =>
  error instanceof ApiError && [400, 404].includes(error.status)
    ? "gone"
    : error instanceof ApiError && error.status === 403
      ? "refused"
      : "failed";

/** Fetches again when they come back to the tab, so two people's changes don't drift apart. */
const useBack = (again: () => void) =>
  useEffect(() => {
    if (!LIVE) return;
    const back = () => document.visibilityState === "visible" && again();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [again]);

export function useList(): { going: Going; again: () => void } {
  const listed = useListed();
  const [bad, setBad] = useState<Going | null>(null);
  const again = useCallback(() => {
    if (!LIVE) return;
    loadList().then(
      () => setBad(null),
      (e) => setBad(wrong(e)),
    );
  }, []);
  useEffect(again, [again]);
  useBack(again);
  return { going: listed ? "ready" : (bad ?? "loading"), again };
}

export function useOpen(
  id = "",
  section = "",
): { going: Going; again: () => void } {
  const e = useEvent(id);
  const got = useGot(id) ?? [];
  const [bad, setBad] = useState<{ key: string; how: Going } | null>(null);
  const key = `${id}/${section}`;
  const again = useCallback(() => {
    if (!LIVE) return;
    load(id, section).then(
      () => setBad(null),
      (error) => setBad({ key, how: wrong(error) }),
    );
  }, [id, section, key]);
  useEffect(again, [again]);
  useBack(again);
  if (!LIVE) return { going: e ? "ready" : "gone", again };
  const there =
    e && !e.brief && partsFor(id, section).every((p) => got.includes(p));
  // What's here is still worth showing when only the refresh failed, unless they've been taken off it.
  const how = bad?.key === key ? bad.how : null;
  return {
    going:
      there && how !== "gone" && how !== "refused"
        ? "ready"
        : (how ?? "loading"),
    again,
  };
}
