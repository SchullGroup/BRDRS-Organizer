/* PINs are the second way onto the door, beside the texted link. Both are rows in the same list, `e.door`. */
import { clock, day, NOW, TODAY } from "../lib";
import { edit } from "../store";
import type { DoorHand, Ev } from "../types";

/** Who is scanning: a row in the door list, and which phone when a PIN is shared. */
export interface Who {
  hand: string;
  phone?: string;
}
/** How many wrong PINs before a phone has to wait, and for how long. The same as for a texted link. */
export const TRIES = 5;
export const WAIT = "15 minutes";

/** TODO(backend): the server's clock, at the venue. */
export const RIGHT_NOW = `${TODAY}T${NOW}`;

export type PinState = "on" | "early" | "over" | "off";
export const pinState = (d: DoorHand): PinState =>
  d.state === "removed"
    ? "off"
    : d.pin && d.pin.until <= RIGHT_NOW
      ? "over"
      : d.pin?.from && d.pin.from > RIGHT_NOW
        ? "early"
        : "on";

/** "11.30pm today", "9am, Sat 6 Feb" */
export const moment = (iso: string) =>
  iso.slice(0, 10) === TODAY
    ? `${clock(iso.slice(11, 16))} today`
    : `${clock(iso.slice(11, 16))}, ${day(iso)}`;
/** Read out in two threes. */
export const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

/** Six digits nobody would guess first. TODO(backend): made and kept by the server. */
export function newPin(e: Ev): string {
  const code = String(
    crypto.getRandomValues(new Uint32Array(1))[0] % 1e6,
  ).padStart(6, "0");
  const easy =
    new Set(code).size < 3 || "01234567890 09876543210".includes(code);
  return easy || e.door.some((d) => d.pin?.code === code) ? newPin(e) : code;
}

/** Counts someone in for whoever scanned them, or takes the last one back. */
export const tally = (id: string, who: Who, by: 1 | -1) =>
  edit(id, (e) => ({
    door: e.door.map((d) =>
      d.id !== who.hand
        ? d
        : {
            ...d,
            state: "scanning",
            scans: Math.max(0, d.scans + by),
            ...(d.pin && {
              pin: {
                ...d.pin,
                phones: d.pin.phones.map((p) =>
                  p.id === who.phone
                    ? { ...p, scans: Math.max(0, p.scans + by), last: NOW }
                    : p,
                ),
              },
            }),
          },
    ),
  }));
