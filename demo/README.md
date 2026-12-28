# Demo

The branch `design/brdrs-2027` publishes as a demo, so people can click through the new design safely.

- Everything runs in the browser on made-up data. It never calls the real BRDRS service, and nothing typed into it is sent anywhere.
- Any email and password signs you in.
- Other branches and the live site don't include any of this. `isDemo` in `vite.ts` (or `next.config.ts` in the vendor portal) decides.
- To make one on a computer: `BRDRS_DEMO=1 npm run build`.

`data/` holds the sample answers. `links.json` says where the other three demos live.

Before this work goes live, delete this folder and the lines that mention `demo` in the config file.
