import { soon } from "../live/soon";
import { switchPage } from "../people/tell";
import type {
  BadgeDesign,
  Ev,
  PageDesign,
  PhoneBadge as Rules,
} from "../types";

export type When = "before" | "day";
const PLAIN: Rules = { who: ["guests", "people", "team"], from: "ticket" };
export const rulesOf = (b: BadgeDesign) => b.phone ?? PLAIN;

/** It's the event page's own Badge page, so switching it here and in the page builder is the same thing. */
export const onPhone = (e: Ev) => !e.page.saved.off.includes("badge");
export const switchPhone = (e: Ev, on: boolean) => {
  const set = (d: PageDesign): PageDesign => ({
    ...d,
    off: on ? d.off.filter((p) => p !== "badge") : [...d.off, "badge"],
  });
  void soon(
    e.id,
    "badge page",
    (at) => switchPage(at, "badge", on),
    (x) => ({
      page: {
        ...x.page,
        saved: set(x.page.saved),
        live: x.page.live && set(x.page.live),
      },
    }),
  );
};
