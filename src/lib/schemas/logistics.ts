import { z } from "zod";
import type { RoomInput, UploadInput } from "@/stores/trips-context";
import type { DocVisibility, Room, Trip, TripDocument } from "@/types/trip";
import { plural } from "../format";

/* ---------- Rooms ---------- */

export interface RoomFormValues {
  name: string;
  type: string;
  /** Digits only. */
  pricePerNight: string;
  /** Digits only. */
  beds: string;
}

export const MAX_BEDS = 8;

export const roomSchema = (trip: Trip, room?: Room) =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(1, "Name the room, like “Room 4”")
        .max(30, "Keep it under 30 characters"),
      type: z
        .string()
        .trim()
        .min(1, "Say what kind of room it is, like “Deluxe Twin”")
        .max(40, "Keep it under 40 characters"),
      pricePerNight: z
        .string()
        .min(1, "Enter the price per night")
        .regex(/^\d+$/, "Enter numbers only")
        .transform(Number)
        .pipe(z.number().min(1_000, "Enter at least ₦1,000")),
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

/* ---------- Documents ---------- */

export const OTHER_DOC = "";

export interface UploadFormValues {
  file: File | null;
  name: string;
  /** A required document's name, or OTHER_DOC. */
  requirement: string;
  /** Member id. */
  uploadedBy: string;
  visibleTo: DocVisibility;
}

const MAX_UPLOAD_MB = 10;

export const uploadSchema = z
  .object({
    file: z
      .instanceof(File, { message: "Choose a file to upload" })
      .nullable()
      .refine((f) => f !== null, "Choose a file to upload")
      .refine(
        (f) => !f || f.size <= MAX_UPLOAD_MB * 1024 * 1024,
        `Choose a file under ${MAX_UPLOAD_MB} MB`,
      ),
    name: z
      .string()
      .trim()
      .min(1, "Name the document")
      .max(60, "Keep it under 60 characters"),
    requirement: z.string(),
    uploadedBy: z.string().min(1, "Choose whose document it is"),
    visibleTo: z.enum(["everyone", "organizers"]),
  })
  .transform((values): UploadInput => ({
    name: values.name,
    fileType: fileTypeOf(values.file!),
    sizeKb: Math.max(1, Math.round(values.file!.size / 1024)),
    uploadedBy: values.uploadedBy,
    visibleTo: values.visibleTo,
    requirement: values.requirement || undefined,
  }));

function fileTypeOf(file: File): TripDocument["fileType"] {
  return file.type.startsWith("image/") ||
    /\.(png|jpe?g|heic|webp)$/i.test(file.name)
    ? "img"
    : "pdf";
}
