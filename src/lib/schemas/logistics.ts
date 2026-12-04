import { z } from "zod";
import type { RoomInput } from "@/services/logistics";
import type { Currency, FileType, Room, Trip } from "@/types/trip";
import { MAX_REQUIREMENTS, OTHER_DOC, toDocType } from "../documents";
import { formatMoney, parseAmount, plural } from "../format";

/* ---------- Rooms ---------- */

export interface RoomFormValues {
  name: string;
  type: string;
  /** As typed, without grouping; the input adds it. */
  pricePerNight: string;
  /** Digits only. */
  beds: string;
  /** Its own stay, YYYY-MM-DD; both empty for the whole trip. */
  checkIn: string;
  checkOut: string;
}

export const MAX_BEDS = 20;

const minPrice = (currency: Currency) => (currency === "NGN" ? 1_000 : 1);

export const roomSchema = (trip: Trip, room?: Room) => {
  const min = minPrice(trip.currency);
  return (
    z
      .object({
        name: z
          .string()
          .trim()
          .min(1, "Name the room, like “Room 4”")
          .max(60, "Keep it under 60 characters"),
        type: z.string().trim().max(60, "Keep it under 60 characters"),
        pricePerNight: z
          .string()
          .min(1, "Enter the price per night")
          .transform(parseAmount)
          .pipe(
            z
              .number({ error: "Enter numbers only" })
              .min(min, `Enter at least ${formatMoney(min, trip.currency)}`),
          ),
        checkIn: z.string(),
        checkOut: z.string(),
        beds: z
          .string()
          .min(1, "Enter how many people it sleeps")
          .regex(/^\d+$/, "Enter a whole number")
          .transform(Number)
          .pipe(
            z
              .number()
              .min(1, "It needs at least 1 bed")
              .max(MAX_BEDS, `Rooms sleep up to ${MAX_BEDS}`),
          ),
      })
      .superRefine((values, ctx) => {
        const clash = trip.rooms.find(
          (r) =>
            r.id !== room?.id &&
            r.name.trim().toLowerCase() === values.name.toLowerCase(),
        );
        if (clash) {
          ctx.addIssue({
            code: "custom",
            path: ["name"],
            message: `There's already a ${clash.name}`,
          });
        }
        const { checkIn, checkOut } = values;
        const dateIssue = (path: "checkIn" | "checkOut", message: string) =>
          ctx.addIssue({ code: "custom", path: [path], message });
        if (checkIn || checkOut) {
          if (!checkIn) dateIssue("checkIn", "Add the check-in day too");
          else if (!checkOut)
            dateIssue("checkOut", "Add the check-out day too");
          else if (checkOut <= checkIn) {
            dateIssue("checkOut", "Choose a day after check-in");
          } else if (trip.startDate && checkIn < trip.startDate) {
            dateIssue("checkIn", "Choose a day during the trip");
          } else if (trip.endDate && checkOut > trip.endDate) {
            dateIssue("checkOut", "Choose a day during the trip");
          }
        }
        const people = room?.occupantIds.length ?? 0;
        if (values.beds < people) {
          ctx.addIssue({
            code: "custom",
            path: ["beds"],
            message: `${room!.name} has ${plural(people, "person", "people")}. Move someone out first.`,
          });
        }
      })
      // Without dates, both are cleared: the room is for the whole trip.
      .transform(({ checkIn, checkOut, ...values }): RoomInput =>
        checkIn && checkOut ? { ...values, checkIn, checkOut } : values,
      )
  );
};

/* ---------- Documents ---------- */

/** A new required document, by its name. Gives its type. */
export const requirementSchema = (required: string[]) =>
  z
    .string()
    .trim()
    .min(1, "Name the document")
    .max(30, "Keep it under 30 characters")
    .transform(toDocType)
    .refine((type) => type !== "", "Use letters or numbers")
    .refine((type) => type !== OTHER_DOC, "Say which document it is")
    .refine((type) => !required.includes(type), "That's already required")
    .refine(
      () => required.length < MAX_REQUIREMENTS,
      `You can require up to ${MAX_REQUIREMENTS} documents`,
    );

const MAX_UPLOAD_MB = 10;
export const UPLOAD_EXTENSIONS = [
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".heic",
  ".doc",
  ".docx",
];

/** Why a file can't be uploaded as a document, or null when it can. */
export function uploadProblem(file: File) {
  const name = file.name.toLowerCase();
  if (!UPLOAD_EXTENSIONS.some((e) => name.endsWith(e))) {
    return "Only PDFs, images and Word documents";
  }
  if (file.size === 0) return "This file is empty";
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
    return `Over ${MAX_UPLOAD_MB} MB`;
  }
  return null;
}

export function fileTypeOf(file: File): FileType {
  if (/\.pdf$/i.test(file.name)) return "pdf";
  return /\.docx?$/i.test(file.name) ? "doc" : "img";
}

/* ---------- Checklist ---------- */

/** "Who's bringing it": each person going ticks it off for themselves. */
export const EVERYONE = "everyone";

export interface ChecklistFormValues {
  text: string;
  /** A member id, "" for no one, or EVERYONE. */
  assigneeId: string;
}

export const checklistSchema = (trip: Trip) =>
  z
    .object({
      text: z
        .string()
        .trim()
        .min(1, "Write what to bring")
        .max(60, "Keep it under 60 characters"),
      assigneeId: z.string(),
    })
    .superRefine(({ text }, ctx) => {
      const clash = trip.checklist.some(
        (i) => i.text.toLowerCase() === text.toLowerCase(),
      );
      if (clash) {
        ctx.addIssue({
          code: "custom",
          path: ["text"],
          message: "That's already on the list",
        });
      }
    })
    .transform(({ text, assigneeId }) => {
      const forEveryone = assigneeId === EVERYONE;
      return {
        text,
        assigneeId: forEveryone ? undefined : assigneeId || undefined,
        forEveryone,
      };
    });
