import type { ActivityItem, ChatMessage, Trip } from "@/types/trip";

export const newId = (prefix: string) =>
  `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

/** An activity feed entry for something you did. */
export const activity = (text: string): ActivityItem => ({
  id: newId("act"),
  actor: "You",
  text,
  at: new Date().toISOString(),
});

/** A chat message from you. */
export const yourMessage = (
  trip: Trip,
  fields: Pick<ChatMessage, "text"> & Partial<ChatMessage>,
): ChatMessage => ({
  id: newId("msg"),
  authorId: trip.members.find((m) => m.isYou)?.id,
  at: new Date().toISOString(),
  seenBy: 0,
  ...fields,
});
