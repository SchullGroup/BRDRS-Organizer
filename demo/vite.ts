import type { Plugin } from "vite";
import links from "./links.json" with { type: "json" };

/** Only this branch publishes as a demo, and never as the live site. `BRDRS_DEMO=1 npm run build` makes one on a computer. */
const BRANCH = "design/brdrs-2027";
export const isDemo =
  process.env.BRDRS_DEMO === "1" ||
  (process.env.VERCEL_ENV !== "production" &&
    process.env.VERCEL_GIT_COMMIT_REF === BRANCH);

/**
 * Turns this app into a demo that runs on made-up data, entirely in the browser: see start.mjs.
 * Any other build is left exactly as it was. Pass the settings the app reads, such as { VITE_API_BASE_URL: "…" }.
 */
export function demoSite(
  settings: (
    links: Record<"website" | "vendor" | "organiser" | "admin", string>,
    home: string,
  ) => Record<string, string>,
): Plugin[] {
  if (!isDemo) return [];
  Object.assign(process.env, settings(links, "https://demo.brdrs.invalid"));
  return [
    {
      name: "brdrs-demo",
      // Keeps the review tools on, such as the list of every screen.
      config: () => ({ define: { "import.meta.env.DEV": "true" } }),
      transformIndexHtml: {
        order: "pre",
        handler: (html) => ({
          // No tracking in a demo.
          html: html.replace(
            /<!-- PASTE THE LINKEDIN[\s\S]*?END OF LINKEDIN INSIGHT TAG -->/,
            "",
          ),
          tags: [
            {
              tag: "meta",
              attrs: { name: "robots", content: "noindex" },
              injectTo: "head",
            },
            {
              tag: "script",
              attrs: { type: "module", src: "/demo/index.mjs" },
              injectTo: "head-prepend",
            },
          ],
        }),
      },
    },
  ];
}
