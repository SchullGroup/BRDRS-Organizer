import { useCallback, useState } from "react";
import { errorMessage } from "@/services/api/client";
import { UploadError } from "@/services/upload";

/** Runs requests one form or section makes, tracking progress and failure. */
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  /**
   * Resolves to whether it worked. `fallback` is shown when the failure has
   * no message written for people.
   */
  const run = useCallback(
    async (action: () => Promise<unknown>, fallback: string) => {
      setError("");
      setPending(true);
      try {
        await action();
        return true;
      } catch (failure) {
        setError(
          failure instanceof UploadError
            ? failure.message
            : errorMessage(failure, fallback),
        );
        return false;
      } finally {
        setPending(false);
      }
    },
    [],
  );

  const clear = useCallback(() => setError(""), []);

  return { pending, error, run, clear };
}
