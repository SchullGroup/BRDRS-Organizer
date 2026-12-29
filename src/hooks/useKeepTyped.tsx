import { useEffect, useRef } from "react";
import { useBlocker } from "react-router-dom";
import { Confirm } from "@/kit/kit";

/**
 * Asks before leaving a long form with things typed in it, by a link, Back or
 * refresh. Put `ask` in the page, and call `letGo` before going on after a save.
 */
export function useKeepTyped(typed: boolean) {
  const free = useRef(false);
  const leave = useBlocker(
    ({ currentLocation, nextLocation }) =>
      typed &&
      !free.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!typed) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!free.current) e.preventDefault();
    };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [typed]);
  return {
    letGo: () => {
      free.current = true;
    },
    ask: (
      <Confirm
        open={leave.state === "blocked"}
        onClose={() => leave.reset?.()}
        title="Leave without saving?"
        action="Leave and lose it"
        danger
        onConfirm={() => leave.proceed?.()}
      >
        What you’ve filled in here isn’t saved yet. You can save it as a draft
        and finish later.
      </Confirm>
    ),
  };
}
