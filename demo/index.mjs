import { startDemo } from "./start.mjs";

startDemo({ load: () => Promise.all([import("./data/organizer.mjs")]), photos: import.meta.glob(["../src/**/media/*.{jpg,png,webp}", "./media/*.jpg"], { query: "?url", import: "default", eager: true }) });
