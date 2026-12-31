/* PINs are the second way onto the door, beside the texted link. Both are rows in the same list, `e.door`. */
import { LIVE } from "@/config/env";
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

/** The day and time at the venue, which may not be where this phone or laptop thinks it is. */
export const rightNow = (zone?: string) =>
  LIVE && zone
    ? new Date()
        .toLocaleString("sv-SE", { timeZone: zone })
        .slice(0, 16)
        .replace(" ", "T")
    : `${TODAY}T${NOW}`;

export type PinState = "on" | "early" | "over" | "off";
export const pinState = (d: DoorHand, now = rightNow()): PinState =>
  d.state === "removed"
    ? "off"
    : d.pin && d.pin.until <= now
      ? "over"
      : d.pin?.from && d.pin.from > now
        ? "early"
        : "on";

/** "11.30pm today", "9am, Sat 6 Feb" */
export const moment = (iso: string, now = rightNow()) =>
  iso.slice(0, 10) === now.slice(0, 10)
    ? `${clock(iso.slice(11, 16))} today`
    : `${clock(iso.slice(11, 16))}, ${day(iso)}`;
/** Read out in two threes. */
export const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

/** Six digits nobody would guess first. Only for the samples: a real one is made by the backend. */
export function newPin(e: Ev): string {
  const code = String(
    crypto.getRandomValues(new Uint32Array(1))[0] % 1e6,
  ).padStart(6, "0");
  const easy =
    new Set(code).size < 3 || "01234567890 09876543210".includes(code);
  return easy || e.door.some((d) => d.pin?.code === code) ? newPin(e) : code;
}

/** Counts someone in for whoever scanned them, or takes the last one back. Only for the samples. */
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
