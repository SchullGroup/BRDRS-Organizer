import { startDemo } from "./start.mjs";

startDemo({ load: () => Promise.all([import("./data/organizer.mjs")]) });
