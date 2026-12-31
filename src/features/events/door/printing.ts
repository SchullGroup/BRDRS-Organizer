/* Saving the badge. Each one asks the backend, or changes the sample in the demo. */
import { LIVE } from "@/config/env";
import { api } from "@/services/api/client";
import { soon } from "../live/soon";
import type { BadgeDesign, Ev } from "../types";

export const setBadge = (e: Ev, change: Partial<BadgeDesign>) => {
  const badge = { ...e.badge, ...change };
  return soon(e.id, "badge", (at) => api.patch(at, { badge }), { badge });
};
/** Emails whoever bought the tickets with no name on. Says how many people that was. */
export const askForNames = async (e: Ev, nameless: number) =>
  LIVE
    ? (
        await api.post<{ asked: number }>(
          `/organiser/events/${e.id}/guests/ask-names`,
        )
      ).asked
    : nameless;
