interface Entry {
  version: number;
  pending: number;
  last: Promise<unknown>;
}

/**
 * Keeps changes to the same thing in order, and tells which loads they've made
 * out of date.
 */
export function createChangeQueue() {
  const entries = new Map<string, Entry>();

  const entryFor = (key: string) => {
    let entry = entries.get(key);
    if (!entry) {
      entry = { version: 0, pending: 0, last: Promise.resolve() };
      entries.set(key, entry);
    }
    return entry;
  };

  return {
    /** Saves a change once the ones before it have settled. */
    run: <T>(key: string, save: () => Promise<T>): Promise<T> => {
      const entry = entryFor(key);
      entry.pending++;
      const result = entry.last.then(save).finally(() => {
        entry.pending--;
        entry.version++;
      });
      entry.last = result.catch(() => {});
      return result;
    },

    /**
     * Call it as a load starts. What it returns says whether the answer still
     * holds: nothing has been changed since, or is being changed now.
     */
    watch: (key: string) => {
      const entry = entryFor(key);
      const { version } = entry;
      return () => entry.pending === 0 && entry.version === version;
    },
  };
}
