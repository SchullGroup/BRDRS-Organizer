import { useCallback, useState } from "react";
import type { PageDesign } from "../types";

interface History {
  now: PageDesign;
  past: PageDesign[];
  next: PageDesign[];
  /** What was changed last and when, so a burst of typing undoes in one step. */
  last: string;
  at: number;
}

/** The design being edited, with undo and redo. */
export function useDesign(first: PageDesign) {
  const [h, setH] = useState<History>({
    now: first,
    past: [],
    next: [],
    last: "",
    at: 0,
  });
  const change = useCallback((part: Partial<PageDesign>) => {
    const key = Object.keys(part).join();
    const at = Date.now();
    setH((old) => {
      const same = old.last === key && at - old.at < 900;
      return {
        now: { ...old.now, ...part },
        past: same ? old.past : [...old.past.slice(-49), old.now],
        next: [],
        last: key,
        at,
      };
    });
  }, []);
  const undo = useCallback(
    () =>
      setH((old) =>
        old.past.length
          ? {
              now: old.past[old.past.length - 1],
              past: old.past.slice(0, -1),
              next: [old.now, ...old.next],
              last: "",
              at: 0,
            }
          : old,
      ),
    [],
  );
  const redo = useCallback(
    () =>
      setH((old) =>
        old.next.length
          ? {
              now: old.next[0],
              past: [...old.past, old.now],
              next: old.next.slice(1),
              last: "",
              at: 0,
            }
          : old,
      ),
    [],
  );
  /** Takes in what was saved, here or by somebody else, without making a step to undo. */
  const settle = useCallback(
    (f: (now: PageDesign) => PageDesign) =>
      setH((old) => ({ ...old, now: f(old.now) })),
    [],
  );
  return {
    settle,
    design: h.now,
    change,
    undo,
    redo,
    canUndo: h.past.length > 0,
    canRedo: h.next.length > 0,
  };
}
