import type {
  DocVisibility,
  FileType,
  Member,
  Requirement,
  Trip,
  TripDocument,
} from "@/types/trip";
import { shortName } from "./format";

/** The type of any document no one is asked for. */
export const OTHER_DOC = "OTHER";

/** Types only organizers can ever see, on every trip. */
export const ALWAYS_PROTECTED = ["PASSPORT", "VISA"];

/** Passports, visas, and the types this trip marked sensitive. */
export const isProtected = (trip: Trip, docType: string) =>
  ALWAYS_PROTECTED.includes(docType) ||
  trip.docSettings.sensitive.includes(docType);

/** Offered as required documents before the organizer adds their own. */
export const SUGGESTED_REQUIREMENTS = ["PASSPORT", "VISA", "YELLOW_FEVER_CARD"];

/** The most types of document a trip can require. */
export const MAX_REQUIREMENTS = 20;

/** "Yellow fever card" to "YELLOW_FEVER_CARD"; "" when nothing can be kept. */
export const toDocType = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

/** "YELLOW_FEVER_CARD" to "Yellow fever card". */
export function docLabel(docType: string) {
  const words = docType.replace(/_+/g, " ").trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : "Document";
}

/** "Passport" to "Passports". */
export const pluralDoc = (label: string) =>
  /s$/i.test(label) ? label : `${label}s`;

export const VISIBILITY: { value: DocVisibility; label: string }[] = [
  { value: "everyone", label: "All members" },
  { value: "organizers", label: "Organizers" },
];

export const FILE_LABELS: Record<FileType, { name: string; badge: string }> = {
  pdf: { name: "PDF", badge: "PDF" },
  img: { name: "Image", badge: "IMG" },
  doc: { name: "Word document", badge: "DOC" },
};

export type DocStatus = "ok" | "protected" | "reported";

export function docStatus(trip: Trip, doc: TripDocument): DocStatus {
  if (doc.reported) return "reported";
  if (isProtected(trip, doc.docType)) return "protected";
  return "ok";
}

/**
 * The link if it's a web address, or null. The backend takes any link a
 * member sends for a public file, including ones that run code.
 */
export function webLink(url: string | null) {
  if (!url) return null;
  try {
    const { protocol, href } = new URL(url);
    return protocol === "https:" || protocol === "http:" ? href : null;
  } catch {
    return null;
  }
}

/** Where to open a public document, or null when it can't be opened as is. */
export const fileLink = (doc: TripDocument) =>
  doc.isPrivate ? null : webLink(doc.url);

/** "Ada O.", or what to say when they're no longer on the trip. */
export const uploaderName = (doc: TripDocument) =>
  doc.uploadedBy === null ? "Someone who left" : shortName(doc.uploadedBy);

/**
 * Whose document it is: "Ada O.", or who uploaded it for them. Older
 * documents have no owner but their uploader.
 */
export function ownerLabel(doc: TripDocument) {
  if (!doc.ownerId) return uploaderName(doc);
  if (doc.ownerName === null) return "Someone who left";
  const owner = shortName(doc.ownerName);
  if (doc.uploadedBy && doc.uploadedBy !== doc.ownerName) {
    return `${owner}, added by ${shortName(doc.uploadedBy)}`;
  }
  return owner;
}

/** Only people going are asked for documents, as the backend's status says. */
export const canBeAsked = (member: Member) =>
  member.rsvp === "going" && !member.isYou;

/** Why someone missing a document can't be asked for it, if they can't. */
export function cantAskReason(member: Member) {
  if (member.isYou) return "That's you";
  if (!member.hasAccount) return "Hasn't joined";
  if (member.rsvp !== "going") return "Not going yet";
  return null;
}

/** What a document request says unless it's changed. */
export const docRequestMessage = (uploadBy: boolean) =>
  uploadBy
    ? "Hi {first name}, please upload your {documents} by {date} so we can finish check-in details."
    : "Hi {first name}, please upload your {documents} so we can finish check-in details.";

export interface RequirementProgress {
  docType: string;
  label: string;
  uploaded: Member[];
  missing: Member[];
  /** Those missing it who can be asked: people going, besides you. */
  canAsk: Member[];
  total: number;
}

function progressOf(
  trip: Trip,
  { docType, uploaded, missing }: Requirement,
): RequirementProgress {
  const pick = (ids: string[]) =>
    trip.members.filter((m) => ids.includes(m.id));
  const missingMembers = pick(missing);
  return {
    docType,
    label: docLabel(docType),
    uploaded: pick(uploaded),
    missing: missingMembers,
    canAsk: missingMembers.filter(canBeAsked),
    total: uploaded.length + missing.length,
  };
}

/** Where each required document stands. */
export const requirementProgress = (trip: Trip) =>
  trip.requirements
    .filter((r) => trip.docSettings.required.includes(r.docType))
    .map((r) => progressOf(trip, r));

/** The last time this member was asked to upload this document. */
export const lastAsked = (trip: Trip, docType: string, memberId: string) =>
  trip.docRequests
    .filter((r) => r.docType === docType && r.memberId === memberId)
    .map((r) => r.at)
    .sort()
    .at(-1);
