import { eventDays } from "../lib";
import { tierName } from "../stats";
import type { BadgeDesign, Ev } from "../types";

export interface Wearer {
  id: string;
  /** What's scanned. Only a ticket has one. */
  code?: string;
  name: string | null;
  /** The band across the badge: Speaker, Team, or their ticket. */
  kind: string;
  role: string;
  img?: string;
  days: string[];
}

export const SIZES: Record<
  BadgeDesign["size"],
  {
    name: string;
    note: string;
    mm: [number, number];
    page: number;
    sheet: string;
  }
> = {
  a6: {
    name: "Large badge",
    note: "A6, 105 by 148 mm. Four to an A4 sheet",
    mm: [105, 148],
    page: 4,
    sheet: "A4 portrait",
  },
  credit: {
    name: "Card",
    note: "86 by 54 mm. Ten to an A4 sheet",
    mm: [86, 54],
    page: 10,
    sheet: "A4 portrait",
  },
  wrist: {
    name: "Wristband",
    note: "250 by 25 mm. Seven to an A4 sheet",
    mm: [250, 25],
    page: 7,
    sheet: "A4 landscape",
  },
};

export type Batch = "guests" | "people" | "team" | "blank";
export const BATCHES: { id: Batch; name: string; note: string }[] = [
  { id: "guests", name: "Ticket holders", note: "One for every ticket" },
  { id: "people", name: "Line-up", note: "Everyone who has confirmed" },
  { id: "team", name: "Team and door staff", note: "Your people on the day" },
  { id: "blank", name: "Spares", note: "Ten with a line to write a name on" },
];
export function wearers(e: Ev, which: Batch[]): Wearer[] {
  const days = eventDays(e);
  return [
    ...(which.includes("people")
      ? e.people
          .filter((p) => p.state === "confirmed")
          .map((p) => ({
            id: p.id,
            name: p.name,
            kind: ["Summit", "Conference"].includes(e.kind)
              ? "Speaker"
              : "Artist",
            role: p.role,
            img: p.img,
            days,
          }))
      : []),
    ...(which.includes("team")
      ? [
          ...e.team
            .filter((t) => t.state === "active")
            .map((t) => ({
              id: t.id,
              name: t.name,
              kind: "Team",
              role: e.host,
              days,
            })),
          ...e.door
            .filter((d) => d.state !== "removed")
            .map((d) => ({
              id: d.id,
              name: d.name,
              kind: "Team",
              role: d.gate,
              days,
            })),
        ]
      : []),
    ...(which.includes("guests")
      ? e.guests
          .filter((g) => g.state === "valid")
          .sort((a, b) => (a.name ?? "~").localeCompare(b.name ?? "~"))
          .map((g) => ({
            id: g.code,
            code: g.code,
            name: g.name,
            kind: tierName(e, g.tier),
            role: "",
            days: e.tiers.find((t) => t.id === g.tier)?.days ?? days,
          }))
      : []),
    ...(which.includes("blank")
      ? Array.from({ length: 10 }, (_, i) => ({
          id: `spare-${i}`,
          name: null,
          kind: "Guest",
          role: "",
          days,
        }))
      : []),
  ];
}
