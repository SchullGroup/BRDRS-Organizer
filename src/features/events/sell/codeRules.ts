import { tierName } from "../stats";
import type { Ev } from "../types";

/** What a code can be: easy to say out loud, and to type. */
export const badCode = (code: string) =>
  /^[A-Z0-9-]{3,24}$/.test(code)
    ? undefined
    : "Use 3 to 24 letters and numbers";
export const tidyCode = (text: string) => text.toUpperCase().replace(/\s/g, "");
/** Which tickets a code is for, in words. None picked means all of them. */
export const tierNames = (e: Ev, ids: string[]) =>
  ids.length ? ids.map((t) => tierName(e, t)).join(", ") : "Every ticket";
