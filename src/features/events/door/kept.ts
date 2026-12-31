/* What the scanner keeps on the phone so it works without signal: who's expected, and scans it still has to hand in.
   Names and ticket types only, with every code hashed. The list goes when the door closes, or after a day. A scan is no
   use to the backend a day after its pass ends, so those go in the end too. */

const DAY = 864e5;
const opened = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const ask = indexedDB.open("brdrs-door", 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore("kept");
    ask.onsuccess = () => ok(ask.result);
    ask.onerror = () => no(ask.error);
  });
async function store<T>(
  mode: IDBTransactionMode,
  ask: (kept: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await opened();
  try {
    return await new Promise<T>((ok, no) => {
      const all = db.transaction("kept", mode);
      const got = ask(all.objectStore("kept"));
      all.oncomplete = () => ok(got.result);
      all.onabort = all.onerror = () => no(all.error);
    });
  } finally {
    db.close();
  }
}
/** A private window may refuse. Then it all lasts until the page is closed. */
const quietly = <T>(doing: Promise<T>) => doing.catch(() => undefined);

export const keep = (key: string, what: unknown) =>
  quietly(store("readwrite", (s) => s.put({ what, at: Date.now() }, key)));
export const kept = async <T>(key: string) =>
  (await quietly(store<{ what: T } | undefined>("readonly", (s) => s.get(key))))
    ?.what;
export const drop = (key: string) =>
  quietly(store("readwrite", (s) => s.delete(key)));
/** Clears away what was left by a phone that never came back to say it had finished. */
export async function sweep() {
  const keys = (await quietly(store("readonly", (s) => s.getAllKeys()))) ?? [];
  for (const key of keys.map(String)) {
    const had = await quietly(
      store<{ at: number } | undefined>("readonly", (s) => s.get(key)),
    );
    const most = key.endsWith("/list") ? DAY : 3 * DAY;
    if (had && Date.now() - had.at > most) await drop(key);
  }
}
