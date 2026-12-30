/* The sample events live in one tab's memory, so a PIN or an invite made here would mean nothing in a new tab.
   This leaves a copy where another tab in the same browser can find it.
   TODO(backend): delete this file. The server knows every PIN, link and invite. */
import { marketing } from "../marketing/sums";
import { edit, findEvent } from "../store";
import type { Ev } from "../types";

const at = (id: string) => `brdrs-sample-${id}`;

export function lend(id: string) {
  const e = findEvent(id);
  if (!e) return;
  try {
    localStorage.setItem(
      at(id),
      JSON.stringify({ door: e.door, marketing: e.marketing }),
    );
  } catch {
    // Private windows can refuse. The link still works in this tab.
  }
}
/** Add what another tab made. Call it when a PIN or an invite isn't one this tab knows. */
export function borrow(id: string) {
  const extra = <T extends { id: string }>(mine: T[], theirs: T[] = []) => [
    ...mine,
    ...theirs.filter((x) => !mine.some((m) => m.id === x.id)),
  ];
  try {
    const kept = localStorage.getItem(at(id));
    if (!kept) return;
    const { door, marketing: m } = JSON.parse(kept) as Pick<
      Ev,
      "door" | "marketing"
    >;
    edit(id, (e) => ({
      door: extra(e.door, door),
      marketing: {
        ...marketing(e),
        sellers: extra(marketing(e).sellers, m?.sellers),
      },
    }));
  } catch {
    // Nothing there, or not ours to read.
  }
}
