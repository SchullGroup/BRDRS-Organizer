import type { ActivityItem } from "@/types/trip";

export const newId = (prefix: string) =>
  `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

/** An activity feed entry for something you did. */
export const activity = (text: string): ActivityItem => ({
  id: newId("act"),
  actor: "You",
  text,
  at: new Date().toISOString(),
});
