import type { Currency, Member, Split, Trip } from "@/types/trip";
import {
  CURRENCY_SYMBOLS,
  daysUntil,
  firstName,
  formatMoney,
  parseISODate,
  toISODate,
} from "@/lib/format";
import { tripDays } from "@/lib/itinerary";
import { splitDay } from "@/lib/ledger";

/* The app's formatting with dates and times written the British way, as the rest of BRDRS writes them.
   Same names as src/lib/format, so a page only changes where it imports from. */
export * from "@/lib/format";

const say = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("en-GB", options);
  return (iso: string) =>
    format.format(parseISODate(iso)).replace(",", "").replace("Sept", "Sep");
};

/** "30 Nov" */
export const formatShortDate = say({ day: "numeric", month: "short" });
/** "Mon 30 Nov" */
export const formatWeekdayDate = say({
  weekday: "short",
  day: "numeric",
  month: "short",
});
/** "Mon 30 Nov 2026" */
export const formatLongDate = say({
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "18 to 28 Dec 2026", "28 Nov to 3 Dec 2026", "28 Dec 2026 to 3 Jan 2027". Without the year: "18 to 28 Dec". */
export function formatDateRange(
  start: string | null,
  end: string | null,
  { withYear = true } = {},
) {
  if (!start || !end) return "Dates not set";
  const from = parseISODate(start),
    to = parseISODate(end);
  const sameYear = from.getFullYear() === to.getFullYear();
  const year = withYear ? ` ${to.getFullYear()}` : "";
  if (start === end) return `${formatShortDate(start)}${year}`;
  if (sameYear && from.getMonth() === to.getMonth())
    return `${from.getDate()} to ${formatShortDate(end)}${year}`;
  return `${formatShortDate(start)}${!sameYear && withYear ? ` ${from.getFullYear()}` : ""} to ${formatShortDate(end)}${year}`;
}

/** "Today", "Yesterday" or "Mon 16 Nov", from a timestamp. */
export function formatDayLabel(iso: string) {
  const day = toISODate(new Date(iso));
  const away = daysUntil(day);
  return away === 0
    ? "Today"
    : away === -1
      ? "Yesterday"
      : formatWeekdayDate(day);
}

/** "14:30" to "2:30pm", "09:00" to "9am" */
export function timeLabel(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

/** "Day 2, Sat 19 Dec"; just the date for a day outside the trip. */
export function dayLabel(trip: Trip, date: string) {
  const index = tripDays(trip).indexOf(date);
  return index < 0
    ? formatWeekdayDate(date)
    : `Day ${index + 1}, ${formatWeekdayDate(date)}`;
}

/** "Paid by Ada on Wed 25 Nov" */
export function payerLabel(trip: Trip, split: Split) {
  const on = `on ${formatWeekdayDate(splitDay(split))}`;
  if (split.fromWallet) return `Paid from the wallet ${on}`;
  const payer = trip.members.find((m) => m.id === split.paidBy);
  return `Paid by ${!payer ? "someone who left" : payer.isYou ? "you" : firstName(payer.name)} ${on}`;
}

/** "Evenly, 6 ways", "Custom amounts", "By room" */
export const splitMethodLabel = (split: Split) =>
  split.method === "custom"
    ? "Custom amounts"
    : split.method === "by-room"
      ? "By room"
      : `Evenly, ${split.shares.length} ways`;

export const ROLE_LABELS = {
  organizer: "Organiser",
  "co-organizer": "Co-organiser",
  member: "Member",
  invitee: "Invited",
} as const;

/** ₦1.99m, $10.7k: for tight places. Never rounds up to a target that hasn't been met. */
export function formatMoneyShort(amount: number, currency: Currency) {
  const cut = (n: number, places: number) =>
    String(Math.floor(n * 10 ** places) / 10 ** places);
  const sign = CURRENCY_SYMBOLS[currency];
  if (amount >= 1_000_000) return `${sign}${cut(amount / 1_000_000, 2)}m`;
  if (amount >= 10_000) return `${sign}${cut(amount / 1_000, 1)}k`;
  return formatMoney(Math.round(amount), currency);
}

/** "11 days to go", "Tomorrow", "Happening now": how far off a trip is. */
export function countdown(days: number) {
  if (days > 1) return { big: String(days), small: "days to go" };
  return days === 1
    ? { big: "1", small: "day to go" }
    : { big: "Now", small: "it’s happening" };
}

/** The app's own labels join facts with a middle dot and use straight quotes; this writes them the way the pages do. */
export const plain = (text: string) =>
  text
    .replace(/([?!.]) · /g, "$1 ")
    .replace(/ · /g, ", ")
    .replace(/(\w)'(\w)/g, "$1’$2");

/** How someone answered. */
export const answerLabel = (member: Member) =>
  member.rsvp === "going"
    ? "Going"
    : member.rsvp === "declined"
      ? "Not coming"
      : member.rsvp === "maybe"
        ? "Might come"
        : member.lastActiveAt
          ? "Hasn’t answered"
          : "Hasn’t joined yet";
