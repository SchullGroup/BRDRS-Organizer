import { z } from "zod";
import { plural } from "@/lib/format";
import type { InviteBy, Invitee } from "@/services/trips";
import type { Trip } from "@/types/trip";

/** The most people one request can invite. */
export const MAX_INVITEES = 50;

export interface InviteeDraft {
  /** Only for React keys. */
  id: string;
  name: string;
  /** An email address or a phone number, depending on how they're invited. */
  contact: string;
}

export interface InviteFormValues {
  invitees: InviteeDraft[];
}

const email = z.email();

/** The longest a phone number can be, counting a leading +. */
export const MAX_PHONE_LENGTH = 15;

/**
 * Keeps only digits and a + at the start, so pasted numbers like
 * "+234 (801) 234-5678" come out as "+2348012345678".
 */
export const normalizePhone = (value: string) =>
  value.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");

/** 7 to 15 characters, counting a leading +. */
const PHONE = /^\+?\d+$/;
const isPhone = (value: string) =>
  PHONE.test(value) && value.length >= 7 && value.length <= MAX_PHONE_LENGTH;

const normalize = (by: InviteBy, value: string) =>
  by === "phone" ? normalizePhone(value.trim()) : value.trim().toLowerCase();

const isBlank = (row: InviteeDraft) => !row.name.trim() && !row.contact.trim();

/** Rows left empty are ignored. */
export const inviteSchema = (trip: Trip, by: InviteBy) =>
  z
    .object({
      invitees: z.array(
        z.object({ id: z.string(), name: z.string(), contact: z.string() }),
      ),
    })
    .superRefine(({ invitees }, ctx) => {
      const issue = (message: string) =>
        ctx.addIssue({ code: "custom", path: ["invitees"], message });

      const rows = invitees.filter((row) => !isBlank(row));
      if (!rows.length) return issue("Add at least one person");

      const onTrip = new Set(
        trip.members.flatMap((m) => {
          const known = by === "phone" ? m.phone : m.email;
          return known ? [normalize(by, known)] : [];
        }),
      );
      const seen = new Set<string>();
      for (const row of rows) {
        const n = invitees.indexOf(row) + 1;
        const value = normalize(by, row.contact);
        const typed = row.contact.trim();
        if (!row.name.trim()) return issue(`Enter a name for person ${n}`);
        if (by === "phone" && !isPhone(value)) {
          return issue(
            `Enter a phone number of 7 to 15 digits for person ${n}, counting the +`,
          );
        }
        if (by === "email" && !email.safeParse(value).success) {
          return issue(`Enter a valid email for person ${n}`);
        }
        if (onTrip.has(value)) return issue(`${typed} is already on this trip`);
        if (seen.has(value)) return issue(`${typed} is listed twice`);
        seen.add(value);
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
    .transform(({ invitees }): Invitee[] =>
      invitees
        .filter((row) => !isBlank(row))
        .map((row) => {
          const name = row.name.trim();
          const value = normalize(by, row.contact);
          return by === "phone"
            ? { name, phoneNumber: value }
            : { name, email: value };
        }),
    );
