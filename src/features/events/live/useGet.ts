import { useEffect, useState } from "react";
import { api, errorMessage } from "@/services/api/client";

/**
 * Asks for one thing when a page or a sheet opens, and again when the address changes. `null` asks for nothing. `pause`
 * is how long to wait first, for an address that changes with every press. What it had stays while it asks `again`.
 */
export function useGet<T>(path: string | null, pause = 0) {
  const [turn, setTurn] = useState(0);
  const [had, setHad] = useState<{ path: string; got?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    let gone = false;
    const timer = setTimeout(() => {
      api.get<T>(path).then(
        (got) => gone || setHad({ path, got }),
        (failure) =>
          gone ||
          setHad({
            path,
            error: errorMessage(failure, "We couldn’t get this. Try again."),
          }),
      );
    }, pause);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [path, turn, pause]);
  const now = had?.path === path ? had : undefined;
  return {
    got: now?.got,
    error: now?.error ?? "",
    again: () => setTurn(turn + 1),
  };
}
