/* Changes that show at once and are sent a moment later: a switch, or a place being dragged round the map. */
import { LIVE } from "@/config/env";
import {
  drawOver,
  edit,
  findEvent,
  put,
  putPart,
  save,
  type Change,
} from "../store";
import type { Part } from "./load";
import { tap } from "./saving";

interface Ahead {
  id: string;
  sample: Change;
  /** How the event was before, for when it can't be saved. */
  was: ReturnType<typeof findEvent>;
  drop: () => void;
}
/** What hasn't been saved yet, by event and thing. The last change to a thing stands for all of them. */
const ahead = new Map<string, Ahead>();
drawOver((e) =>
  [...ahead.values()]
    .filter((a) => a.id === e.id)
    .reduce(
      (x, { sample: s }) => ({ ...x, ...(typeof s === "function" ? s(x) : s) }),
      e,
    ),
);

/** One at a time, so an older change can't land on top of a newer one. */
let line: Promise<unknown> = Promise.resolve();

/**
 * `save`, for something that's easy to undo. It shows straight away, and goes back to how it was with the backend's own
 * words if it isn't taken. `thing` names what's changing: when it changes again within `wait`, only the last is sent, so
 * `ask` sends all of it. Says whether this one was saved.
 */
export function soon(
  id: string,
  thing: string,
  ask: (at: string) => Promise<unknown>,
  sample: Change,
  { wait = 300, lists = [] as Part[] } = {},
): Promise<boolean> {
  if (!LIVE) {
    edit(id, sample);
    return Promise.resolve(true);
  }
  const key = `${id}/${thing}`;
  return new Promise((done) => {
    const had = ahead.get(key);
    had?.drop();
    const send = async () => {
      if (ahead.get(key) !== mine) return;
      mine.drop = () => {};
      const ok = !!findEvent(id) && (await tap(() => save(id, ask, {}, lists)));
      if (ahead.get(key) === mine) {
        ahead.delete(key);
        if (!ok && mine.was) {
          put(mine.was);
          // `put` leaves the long lists as they are.
          for (const l of lists)
            putPart(id, l, { [l]: mine.was[l as "bought"] });
          // Somebody else may have changed the rest of it since.
          await save(id, async () => {}, {}, lists);
        }
      }
      done(ok);
    };
    const timer = setTimeout(() => (line = line.then(send)), wait);
    const mine: Ahead = {
      id,
      sample,
      was: had?.was ?? findEvent(id),
      drop: () => {
        clearTimeout(timer);
        done(false);
      },
    };
    ahead.set(key, mine);
    const now = findEvent(id);
    if (now) put(now);
  });
}
