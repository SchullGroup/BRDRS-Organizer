/* Door staff have no account. They swap a link and a code, or a PIN, for a pass, and their phone keeps it so closing the
   page and coming back works. It's sent as a header and never goes in an address. */
import { api, ApiError, apiRequest } from "@/services/api/client";
import type { Spot } from "./spots";

/** Somewhere a pass may scan, as the backend sends it. */
interface Place extends Pick<Spot, "id" | "kind" | "name"> {
  note?: string;
  day: string | null;
}
/** All that door staff are told about the event. */
export interface DoorEvent {
  id: string;
  name: string;
  host: string;
  cover: string;
  focus: string;
  dates: string;
  start: string | null;
  venue: string;
  city: string;
  timezone?: string;
  state: "open" | "cancelled" | "over";
  /** The event day it is now, or null when it isn't on. */
  today: string | null;
  /** The day they're scanning for: today, or the next one while it's practice. */
  day: string | null;
}
export interface Pass {
  kind: "link" | "pin";
  name: string;
  spot: Place;
  spots: Place[];
  state: "invited" | "ready" | "removed";
  from: string | null;
  until: string;
  event: DoorEvent;
}
/** A pass that's open on this phone. */
export interface Held extends Pass {
  session: string;
  phone: string;
}

export const toSpot = (p: Place): Spot => ({
  ...p,
  note: p.note ?? "",
  day: p.day ?? undefined,
});

/** Kept here too, for a private window that won't store anything. */
const open = new Map<string, Held>();
const at = (event: string) => `brdrs-door-${event}`;
export function hold(pass: Held) {
  open.set(pass.event.id, pass);
  try {
    localStorage.setItem(at(pass.event.id), JSON.stringify(pass));
  } catch {
    // It works until the page is closed.
  }
}
export function heldFor(event: string): Held | null {
  const here = open.get(event);
  if (here) return here;
  try {
    const kept = JSON.parse(localStorage.getItem(at(event)) ?? "null");
    if (kept) open.set(event, kept);
    return kept;
  } catch {
    return null;
  }
}
export function letGo(event: string) {
  open.delete(event);
  try {
    localStorage.removeItem(at(event));
  } catch {
    // Nothing was kept.
  }
}

interface Asked {
  body?: unknown;
  query?: Record<string, string>;
  /** How long to wait for an answer, in milliseconds. */
  patience?: number;
}
/** Asks one door address. The same ones exist for a phone with a pass and for someone on the event's team. */
export type Ask = <T>(
  method: "GET" | "POST",
  path: string,
  what?: Asked,
) => Promise<T>;
const asking =
  (root: string, session?: string): Ask =>
  async <T>(
    method: "GET" | "POST",
    path: string,
    // There's a queue. Any longer and it's the signal they're waiting on.
    { patience = 5000, ...what }: Asked = {},
  ) =>
    (
      await apiRequest<T>(method, root + path, {
        ...what,
        ...(session && { auth: false, headers: { "x-door-pass": session } }),
        signal: AbortSignal.timeout(patience),
      })
    ).data;
export const asPhone = (session: string) =>
  asking("/live-events/door", session);
export const asTeam = (event: string) =>
  asking(`/organiser/events/${event}/door`);

/** Before they have a pass: looking at the event, a link or a PIN. */
export const doorApi = {
  event: (event: string) =>
    api.get<DoorEvent>(`/live-events/door/event/${encodeURIComponent(event)}`, {
      auth: false,
    }),
  look: (token: string) =>
    api.post<Pass>("/live-events/door/look", { token }, { auth: false }),
  open: (token: string, code: string) =>
    api.post<Held>("/live-events/door/open", { token, code }, { auth: false }),
  decline: (token: string) =>
    api.post("/live-events/door/decline", { token }, { auth: false }),
  pin: (event: string, pin: string) =>
    api.post<Pass>("/live-events/door/pin", { event, pin }, { auth: false }),
  openPin: (event: string, pin: string, name: string) =>
    api.post<Held>(
      "/live-events/door/pin/open",
      { event, pin, name },
      { auth: false },
    ),
};

/** Nothing got through, or the backend is too busy. Either way it's worth trying again. */
export const noSignal = (error: unknown) =>
  error instanceof ApiError
    ? error.isNetworkError || error.status >= 500 || error.status === 429
    : error instanceof DOMException;
