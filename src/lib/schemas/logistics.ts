import { z } from "zod";
import type { RoomInput } from "@/services/logistics";
import type {
  Currency,
  DocVisibility,
  FileType,
  Room,
  Trip,
} from "@/types/trip";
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
}

export const MAX_BEDS = 20;

const minPrice = (currency: Currency) => (currency === "NGN" ? 1_000 : 1);

export const roomSchema = (trip: Trip, room?: Room) => {
  const min = minPrice(trip.currency);
  return z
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
      const people = room?.occupantIds.length ?? 0;
      if (values.beds < people) {
        ctx.addIssue({
          code: "custom",
          path: ["beds"],
          message: `${room!.name} has ${plural(people, "person", "people")}. Move someone out first.`,
        });
      }
    })
    .transform((values): RoomInput => values);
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

export interface UploadFormValues {
  file: File | null;
  name: string;
  docType: string;
  visibleTo: DocVisibility;
}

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

export const uploadSchema = z.object({
  file: z
    .instanceof(File, { message: "Choose a file to upload" })
    .refine(
      (f) => UPLOAD_EXTENSIONS.some((e) => f.name.toLowerCase().endsWith(e)),
      "Choose a PDF, image or Word document",
    )
    .refine((f) => f.size > 0, "That file is empty")
    .refine(
      (f) => f.size <= MAX_UPLOAD_MB * 1024 * 1024,
      `Choose a file under ${MAX_UPLOAD_MB} MB`,
    ),
  name: z
    .string()
    .trim()
    .min(1, "Name the document")
    .max(60, "Keep it under 60 characters"),
  docType: z.string(),
  visibleTo: z.enum(["everyone", "organizers"]),
});

export function fileTypeOf(file: File): FileType {
  if (/\.pdf$/i.test(file.name)) return "pdf";
  return /\.docx?$/i.test(file.name) ? "doc" : "img";
}

/* ---------- Checklist ---------- */

export interface ChecklistFormValues {
  text: string;
  /** A member id, or "" for no one. */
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
    .transform(({ text, assigneeId }) => ({
      text,
      assigneeId: assigneeId || undefined,
    }));
