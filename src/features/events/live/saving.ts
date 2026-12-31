import { toast } from "@/kit/toast";
import { useAction } from "@/hooks/useAction";
import { errorMessage } from "@/services/api/client";
import { UploadError } from "@/services/upload";

const FALLBACK = "That didn’t save. Try again in a moment.";

/**
 * For a form or a sheet: `busy` for its button, and `error` to show beside it in a Notice. `run` says whether it worked,
 * so the sheet only closes when it did.
 */
export function useSaving() {
  const { pending, error, run, clear } = useAction();
  return {
    busy: pending,
    error,
    /** For a sheet that opens again on something else. */
    clear,
    run: async (action: () => Promise<unknown>, said?: string) => {
      const ok = await run(action, FALLBACK);
      if (ok && said) toast(said);
      return ok;
    },
  };
}

/** For a switch or a one-tap button, which have nowhere of their own to say what went wrong. */
export async function tap(action: () => Promise<unknown>, said?: string) {
  try {
    await action();
    if (said) toast(said);
    return true;
  } catch (failure) {
    toast(
      failure instanceof UploadError
        ? failure.message
        : errorMessage(failure, FALLBACK),
    );
    return false;
  }
}
