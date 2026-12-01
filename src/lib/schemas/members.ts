import { z } from "zod";
import { plural, startOfToday, toISODate } from "@/lib/format";
import type {
  InviteInput,
  ReminderInput,
  ReminderKind,
} from "@/services/trips";
import type { ReminderChannel, Trip } from "@/types/trip";

/** The most people one request can invite. */
export const MAX_INVITEES = 50;

export interface InviteeDraft {
  /** Only for React keys. */
  id: string;
  name: string;
  /** An email address or a phone number. */
  contact: string;
}

export interface InviteFormValues {
  invitees: InviteeDraft[];
  /** "Add them as": only the organizer can add co-organizers. */
  role: "invitee" | "co-organizer";
  /** Their own RSVP date, YYYY-MM-DD; empty for the trip's. */
  rsvpBy: string;
  /** Sent with the invite; empty for the standard one. */
  message: string;
}

/** The longest invite message the backend takes. */
export const MAX_INVITE_MESSAGE = 500;

/**
 * The last day someone can be given to RSVP by: the day before the trip
 * starts, since the backend wants it before the start.
 */
export function lastRsvpDay(trip: Trip) {
  if (!trip.startDate) return undefined;
  const day = new Date(`${trip.startDate}T00:00:00`);
  day.setDate(day.getDate() - 1);
  return toISODate(day);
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

/** Anything with an @ is taken for an email; the rest for a phone number. */
const isEmailLike = (value: string) => value.includes("@");

const normalize = (value: string) =>
  isEmailLike(value)
    ? value.trim().toLowerCase()
    : normalizePhone(value.trim());

const isBlank = (row: InviteeDraft) => !row.name.trim() && !row.contact.trim();

/** Rows left empty are ignored. */
export const inviteSchema = (trip: Trip) =>
  z
    .object({
      invitees: z.array(
        z.object({ id: z.string(), name: z.string(), contact: z.string() }),
      ),
      role: z.enum(["invitee", "co-organizer"]),
      rsvpBy: z.string().superRefine((day, ctx) => {
        if (!day) return;
        const last = lastRsvpDay(trip);
        if (day < toISODate(startOfToday())) {
          ctx.addIssue({ code: "custom", message: "Choose today or later" });
        } else if (last && day > last) {
          ctx.addIssue({
            code: "custom",
            message: "Choose a day before the trip starts",
          });
        }
      }),
      message: z
        .string()
        .max(
          MAX_INVITE_MESSAGE,
          `Keep the message to ${MAX_INVITE_MESSAGE} characters`,
        ),
    })
    .superRefine(({ invitees }, ctx) => {
      const issue = (message: string) =>
        ctx.addIssue({ code: "custom", path: ["invitees"], message });

      const rows = invitees.filter((row) => !isBlank(row));
      if (!rows.length) return issue("Add at least one person");

      const onTrip = new Set(
        trip.members.flatMap((m) =>
          [m.email, m.phone].flatMap((known) =>
            known ? [normalize(known)] : [],
          ),
        ),
      );
      const seen = new Set<string>();
      for (const row of rows) {
        const n = invitees.indexOf(row) + 1;
        const typed = row.contact.trim();
        const value = normalize(typed);
        if (!row.name.trim()) return issue(`Enter a name for person ${n}`);
        if (!typed) {
          return issue(`Enter an email or phone number for person ${n}`);
        }
        if (isEmailLike(typed)) {
          if (!email.safeParse(value).success) {
            return issue(`Enter a valid email for person ${n}`);
          }
        } else if (!isPhone(value)) {
          return issue(
            `Enter an email, or a phone number of 7 to 15 digits, for person ${n}`,
          );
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
    .transform(({ invitees, role, rsvpBy, message }): InviteInput => ({
      invitees: invitees
        .filter((row) => !isBlank(row))
        .map((row) => {
          const name = row.name.trim();
          const value = normalize(row.contact);
          return isEmailLike(row.contact)
            ? { name, email: value }
            : { name, phoneNumber: value };
        }),
      role: trip.myRole === "organizer" ? role : "invitee",
      rsvpBy: rsvpBy || undefined,
      message: message.trim() || undefined,
    }));

/** How often a repeating reminder can go out, in days. */
export const REPEAT_DAYS = [1, 2, 3, 5, 7] as const;

export interface ReminderValues {
  memberIds: string[];
  channels: ReminderChannel[];
  message: string;
  repeat: boolean;
  /** One of REPEAT_DAYS, as text for the select. */
  everyDays: string;
  /** The last day it repeats, YYYY-MM-DD; empty for the default. */
  stopOn: string;
}

export const reminderSchema = (kind: ReminderKind) =>
  z
    .object({
      memberIds: z.array(z.string()).min(1, "Add at least one person"),
      channels: z
        .array(z.enum(["push", "sms", "email"]))
        .min(1, "Choose at least one way to send it"),
      message: z
        .string()
        .trim()
        .min(20, "Write a message of at least 20 characters")
        .max(480, "Keep the message under 480 characters"),
      repeat: z.boolean(),
      everyDays: z.string(),
      stopOn: z.string(),
    })
    .superRefine(({ repeat, stopOn }, ctx) => {
      if (repeat && stopOn && stopOn < toISODate(startOfToday())) {
        ctx.addIssue({
          code: "custom",
          path: ["stopOn"],
          message: "Choose today or later",
        });
      }
    })
    .transform((values): ReminderInput => ({
      kind,
      memberIds: values.memberIds,
      channels: values.channels,
      message: values.message,
      repeatEveryDays: values.repeat ? Number(values.everyDays) : null,
      stopOn: values.repeat && values.stopOn ? values.stopOn : undefined,
    }));
