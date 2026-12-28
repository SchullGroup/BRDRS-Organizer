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
>;
export type Bad = Partial<
  Record<"name" | "start" | "end" | "city" | "venue", string>
>;
/** What's missing, in words that say how to fix it. */
export function check(v: Known, part: "basics" | "when" | "where"): Bad {
  if (part === "basics")
    return v.name.trim() ? {} : { name: "Give your event a name" };
  if (part === "when")
    return {
      ...(!v.start && { start: "Choose the first day" }),
      ...(v.start &&
        v.end &&
        v.end <= v.start && {
          end: "This is before it starts. Choose a later day or time",
        }),
    };
  return {
    ...(!v.city && { city: "Choose a city" }),
    ...(!v.venue.trim() && { venue: "Name the venue, or “To be announced”" }),
  };
}
