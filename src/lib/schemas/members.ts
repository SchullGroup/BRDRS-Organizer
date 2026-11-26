import { z } from "zod";
import { plural } from "@/lib/format";
import type { Trip } from "@/types/trip";

/** The most people one request can invite. */
export const MAX_INVITEES = 50;

export interface InviteeDraft {
  /** Only for React keys. */
  id: string;
  name: string;
  email: string;
}

export interface InviteFormValues {
  invitees: InviteeDraft[];
}

const email = z.email();

const isBlank = (row: InviteeDraft) => !row.name.trim() && !row.email.trim();

/** Rows left empty are ignored. */
export const inviteSchema = (trip: Trip) =>
  z
    .object({
      invitees: z.array(
        z.object({ id: z.string(), name: z.string(), email: z.string() }),
      ),
    })
    .superRefine(({ invitees }, ctx) => {
      const issue = (message: string) =>
        ctx.addIssue({ code: "custom", path: ["invitees"], message });

      const rows = invitees.filter((row) => !isBlank(row));
      if (!rows.length) return issue("Add at least one person");

      const onTrip = new Set(trip.members.map((m) => m.email?.toLowerCase()));
      const seen = new Set<string>();
      for (const row of rows) {
        const n = invitees.indexOf(row) + 1;
        const address = row.email.trim().toLowerCase();
        if (!row.name.trim()) return issue(`Enter a name for person ${n}`);
        if (!email.safeParse(address).success) {
          return issue(`Enter a valid email for person ${n}`);
        }
        if (onTrip.has(address)) {
          return issue(`${row.email.trim()} is already on this trip`);
        }
        if (seen.has(address)) {
          return issue(`${row.email.trim()} is listed twice`);
        }
        seen.add(address);
      }

      const { maxGroupSize, members } = trip;
      if (maxGroupSize && members.length + rows.length > maxGroupSize) {
        const spots = Math.max(0, maxGroupSize - members.length);
        issue(
          spots
            ? `This trip is limited to ${maxGroupSize} people, so there's room for ${plural(spots, "more person", "more people")}`
            : `This trip is full: it's limited to ${maxGroupSize} people`,
        );
      }
    })
    .transform(({ invitees }) =>
      invitees
        .filter((row) => !isBlank(row))
        .map((row) => ({
          name: row.name.trim(),
          email: row.email.trim().toLowerCase(),
        })),
    );
