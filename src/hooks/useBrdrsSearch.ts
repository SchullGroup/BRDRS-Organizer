import { useEffect, useState } from "react";
import { errorMessage } from "@/services/api/client";
import { itineraryService, type BrdrsSearch } from "@/services/itinerary";
import type { BrdrsOffering } from "@/types/trip";

/** How long typing has to pause before it searches. */
const DEBOUNCE_MS = 300;

interface Result {
  /** The search these are for. */
  key: string;
  offerings: BrdrsOffering[];
  error: string;
}

/**
 * Searches BRDRS as the search changes. The last results stay up while the
 * next ones load, and a search that's been replaced is dropped.
 */
export function useBrdrsSearch(tripId: string, search: BrdrsSearch) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const params = JSON.stringify(search);
  const key = `${params}#${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      itineraryService
        .searchBrdrs(
          tripId,
          JSON.parse(params) as BrdrsSearch,
          controller.signal,
        )
        .then((offerings) => setResult({ key, offerings, error: "" }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setResult({
            key,
            offerings: [],
            error: errorMessage(error, "We couldn't search BRDRS. Try again."),
          });
        });
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [tripId, params, key]);

  return {
    /** Null until the first results come back. */
    offerings: result?.offerings ?? null,
    error: result?.key === key ? result.error : "",
    loading: result?.key !== key,
    retry: () => setAttempt((n) => n + 1),
  };
}
