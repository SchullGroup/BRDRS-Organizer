import { LIVE } from "@/config/env";
import { TODAY } from "../lib";
import type { Ev } from "../types";

/** What the forms ask for. */
export type Known = Pick<
  Ev,
  | "name"
  | "kind"
  | "blurb"
  | "cover"
  | "start"
  | "end"
  | "city"
  | "venue"
  | "address"
  | "at"
  | "world"
  | "currency"
  | "age"
  | "ageNote"
  | "people"
  | "mas"
  /** Only on real events. */
  | "country"
>;
export type Bad = Partial<
  Record<"name" | "start" | "end" | "city" | "country" | "venue", string>
>;
/** What's missing, in words that say how to fix it. */
/** `was` is the start already saved: an event that has begun keeps its own past date. */
export function check(
  v: Known,
  part: "basics" | "when" | "where",
  was?: string | null,
): Bad {
  if (part === "basics")
    return v.name.trim() ? {} : { name: "Give your event a name" };
  if (part === "when")
    return {
      ...(!v.start && { start: "Choose the first day" }),
      ...(v.start &&
        v.start !== was &&
        v.start.slice(0, 10) < TODAY && { start: "This day has gone" }),
      ...(v.start &&
        v.end &&
        v.end <= v.start && {
          end: "This is before it starts. Choose a later day or time",
        }),
    };
  return {
    ...(!v.city && { city: "Choose a city" }),
    ...(LIVE && !v.country && { country: "Choose the country" }),
    ...(!v.venue.trim() && { venue: "Name the venue, or “To be announced”" }),
  };
}
