/** Buyers who haven't said where they live are counted together, and that isn't a place anybody is travelling from. */
export const whereKnown = (c: { name: string }) =>
  !!c.name && c.name !== "Not known";
export const NO_CITIES =
  "Nobody who’s bought has told us where they live yet. This fills in as they do.";
