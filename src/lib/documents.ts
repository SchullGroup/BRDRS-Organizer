import type { DocVisibility, Member, Trip, TripDocument } from "@/types/trip";

/** Offered as required documents before the organizer adds their own. */
export const SUGGESTED_REQUIREMENTS = ["Passport", "Visa", "Yellow fever card"];

export const VISIBILITY: { value: DocVisibility; label: string }[] = [
  { value: "everyone", label: "All members" },
  { value: "organizers", label: "Organizers" },
];

export type DocStatus = "ok" | "encrypted" | "reported";

/** Reports come first; required documents like passports are encrypted. */
export function docStatus(doc: TripDocument): DocStatus {
  if (doc.report) return "reported";
  if (doc.requirement) return "encrypted";
  return "ok";
}

/** "Passport" → "Passports". */
export const pluralDoc = (requirement: string) =>
  /s$/i.test(requirement) ? requirement : `${requirement}s`;

/** Who must upload required documents: everyone going. */
export const docMembers = (trip: Trip) =>
  trip.members.filter((m) => m.rsvp === "going");

export function requirementProgress(trip: Trip, requirement: string) {
  const members = docMembers(trip);
  const has = (m: Member) =>
    trip.documents.some(
      (d) => d.requirement === requirement && d.uploadedBy === m.id,
    );
  return {
    requirement,
    uploaded: members.filter(has),
    missing: members.filter((m) => !has(m)),
    total: members.length,
  };
}

/** The last time this member was asked to upload this document. */
export const lastAsked = (trip: Trip, requirement: string, memberId: string) =>
  trip.docRequests
    .filter((r) => r.requirement === requirement && r.memberId === memberId)
    .map((r) => r.at)
    .sort()
    .at(-1);
