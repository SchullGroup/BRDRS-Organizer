import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { LIVE } from "@/config/env";
import { CURRENCY_SYMBOLS as SIGN } from "@/lib/format";
import type { Currency, Ev } from "./types";

/** Fixed for the sample events, so they stay upcoming, live and past. The real ones keep time below. */
export let TODAY = "2026-12-28";
export let NOW = "20:40";
if (LIVE) {
  const tick = () => {
    const now = new Date();
    TODAY = now.toLocaleDateString("en-CA");
    NOW = now.toLocaleTimeString("en-GB").slice(0, 5);
  };
  tick();
  setInterval(tick, 15_000);
}

/** The website's address. Set VITE_SITE_URL to point somewhere else, such as staging. */
export const SITE_URL: string =
  import.meta.env.VITE_SITE_URL ??
  (import.meta.env.DEV ? "http://localhost:4621" : "https://brdrs.io");
export const liveUrl = (e: Pick<Ev, "id" | "slug">) =>
  `${SITE_URL}/live/${e.slug ?? e.id}`;
/** What people see and type. TODO(copy): confirm the public address. */
export const shortUrl = (e: Pick<Ev, "id" | "slug">) =>
  `brdrs.io/live/${e.slug ?? e.id}`;

const plain = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
/** TT$25.50, not TT$25.5. */
const cents = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
/** To the nearest cent, so shares of an odd total don't trail decimals. */
export const toCents = (n: number) => Math.round(n * 100) / 100;
export const num = (n: number) => plain.format(n);
export const money = (n: number, c: Currency) =>
  `${n < 0 ? "-" : ""}${SIGN[c]}${(n % 1 ? cents : plain).format(Math.abs(n))}`;
/** ₦1.2m, TT$48k: for chart axes and tight spaces. */
export const moneyShort = (n: number, c: Currency) =>
  SIGN[c] +
  (n >= 1e6
    ? `${plain.format(Math.round(n / 1e5) / 10)}m`
    : n >= 1e3
      ? `${plain.format(Math.round(n / 1e2) / 10)}k`
      : plain.format(n));
export const sign = (c: Currency) => SIGN[c];

/** "1 ticket", "12 tickets"; pass the plural when it isn't just an s. */
export const many = (n: number, one: string, more = `${one}s`) =>
  `${num(n)} ${n === 1 ? one : more}`;
export const pct = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 100) : 0;

const at = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00`);
/** "Fri 8 Jan", or "Fri 8 Jan 2027" with a year. */
export const day = (iso: string, year = false) =>
  at(iso)
    .toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      ...(year && { year: "numeric" }),
    })
    .replace(",", "");
/** "8 Jan" */
export const shortDay = (iso: string) =>
  at(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const addDays = (iso: string, n: number) => {
  const d = at(iso);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
export const daysTo = (iso: string) =>
  Math.round((at(iso).getTime() - at(TODAY).getTime()) / 864e5);
/** "17:30" to "5.30pm", "09:00" to "9am" */
export const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}${m ? `.${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};
export const eventDays = (e: Pick<Ev, "start" | "end">) => {
  if (!e.start) return [];
  const first = e.start.slice(0, 10);
  const last = (e.end ?? e.start).slice(0, 10);
  // A night that ends in the small hours is still one event day.
  const span = Math.max(
    0,
    Math.round((at(last).getTime() - at(first).getTime()) / 864e5) -
      ((e.end ?? "T12").slice(11, 13) < "08" ? 1 : 0),
  );
  return Array.from({ length: span + 1 }, (_, i) => addDays(first, i));
};
/** "Sat 6 Feb 2027", or "Thu 21 to Sat 23 Jan 2027". */
export const when = (e: Pick<Ev, "start" | "end" | "status">) => {
  const days = eventDays(e);
  if (!days.length) return "Date not set";
  // The old date is off, so nothing should count down to it.
  if (e.status === "postponed") return "New date to follow";
  if (days.length === 1) return day(days[0], true);
  const first = days[0];
  const last = days[days.length - 1];
  const start =
    first.slice(0, 7) === last.slice(0, 7)
      ? day(first).replace(/ \w+$/, "")
      : day(first);
  return `${start} to ${day(last, true)}`;
};
export const whereabouts = (e: Pick<Ev, "venue" | "city">) =>
  e.venue ? `${e.venue}, ${e.city}` : e.city || "Venue not set";
/** "Today", "Tomorrow", "In 24 days" */
export const countdown = (iso: string) => {
  const n = daysTo(iso);
  return n === 0
    ? "Today"
    : n === 1
      ? "Tomorrow"
      : n > 0
        ? `In ${n} days`
        : `${-n} days ago`;
};

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export const newId = () => Math.random().toString(36).slice(2, 9);
export const isEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text.trim());

/** `?show=empty` opens a page in one of its states, for reviewing. */
export const useShow = () => useSearchParams()[0].get("show");

/** The tab's name before any event page changed it. Group trips keep theirs. */
const PORTAL_TITLE = document.title;
export function useTitle(title: string) {
  useEffect(() => {
    document.title = `${title} | BRDRS Events`;
    return () => {
      document.title = PORTAL_TITLE;
    };
  }, [title]);
}

export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** What someone typed, ending in one full stop so it can sit beside our own sentences. */
export const sentence = (text = "") =>
  !text.trim() || /[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;
