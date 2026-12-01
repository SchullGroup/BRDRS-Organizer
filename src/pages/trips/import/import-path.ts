import type { ImportFrom } from "@/services/itinerary";

export const IMPORT_PATH = "/trips/import";

/** The review page for an itinerary, by its ID or a share link. */
export const importPath = (from: ImportFrom) =>
  `${IMPORT_PATH}?${new URLSearchParams(
    "itineraryId" in from
      ? { itinerary: from.itineraryId }
      : { link: from.shareLink },
  )}`;

/** What the review page was opened for, or null when it's neither. */
export function importFrom(params: URLSearchParams): ImportFrom | null {
  const itineraryId = params.get("itinerary");
  if (itineraryId) return { itineraryId };
  const shareLink = params.get("link");
  return shareLink ? { shareLink } : null;
}
