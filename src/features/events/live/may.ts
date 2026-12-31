/* Who may open what. The backend checks all of it again: this only keeps people off pages that would refuse them. */
import type { Ev, Role } from "../types";

const ALL: Role[] = ["owner", "manager", "marketing", "finance"];
const CAN = {
  see: ALL,
  page: ["owner", "manager", "marketing"],
  news: ["owner", "manager", "marketing"],
  promos: ["owner", "manager", "marketing"],
  tickets: ["owner", "manager"],
  people: ["owner", "manager", "finance"],
  refunds: ["owner", "manager", "finance"],
  payouts: ["owner", "finance"],
  run: ["owner", "manager"],
  team: ["owner"],
  door: ["owner", "manager", "door"],
} satisfies Record<string, Role[]>;
export type Can = keyof typeof CAN;

/** A sample event has no role on it, and everything is open. */
export const may = (e: Pick<Ev, "role">, can: Can) =>
  !e.role || (CAN[can] as Role[]).includes(e.role);

/** What each page needs. One that isn't here is for everyone who can see the event. */
const PAGES: Record<string, Can> = {
  page: "page",
  costumes: "people",
  merch: "see",
  attendees: "people",
  orders: "people",
  announcements: "news",
  networking: "page",
  "check-in": "run",
  badges: "people",
  payouts: "payouts",
  team: "see",
  scan: "door",
};
export const mayOpen = (e: Pick<Ev, "role">, section: string) =>
  may(e, PAGES[section] ?? "see");
