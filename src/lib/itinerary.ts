import type { Trip } from "@/types/trip";
import {
  formatWeekdayDate,
  parseISODate,
  startOfToday,
  toISODate,
} from "./format";

/** Every date from the start of the trip to the end, up to 60 days. */
export function tripDays(trip: Pick<Trip, "startDate" | "endDate">) {
  if (!trip.startDate || !trip.endDate) return [];
  const days: string[] = [];
  const end = parseISODate(trip.endDate);
  for (
    let day = parseISODate(trip.startDate);
    day <= end && days.length < 60;
    day.setDate(day.getDate() + 1)
  ) {
    days.push(toISODate(day));
  }
  return days;
}

/** "Day 2 · Sat, Dec 19"; just the date for a day outside the trip. */
export function dayLabel(trip: Trip, date: string) {
  const index = tripDays(trip).indexOf(date);
  const when = formatWeekdayDate(date);
  return index < 0 ? when : `Day ${index + 1} · ${when}`;
}

/** "14:30" → "2:30 PM" */
export function timeLabel(time: string) {
  const [h, m] = time.split(":").map(Number);
  const hour = h % 12 || 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** The trip's days that haven't passed, or all of them once it's over. */
export function daysAhead(trip: Trip) {
  const days = tripDays(trip);
  const today = toISODate(startOfToday());
  const ahead = days.filter((day) => day >= today);
  return ahead.length ? ahead : days;
}
