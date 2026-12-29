// Runs the pretend BRDRS server inside the page, for demo builds only. Nothing typed into a demo leaves the browser:
// requests to HOME are answered here, and anything else that would send data to another site is stopped.
import { answer } from "./answer.mjs";

export const HOME = "https://demo.brdrs.invalid"; // .invalid never exists, so a request that slips past goes nowhere
const MAPS = /^https:\/\/([a-z]\.)?tile\.openstreetmap\.org\//;

const text = (body) => (typeof body === "string" ? body : JSON.stringify(body));
const kind = (body) => (typeof body === "string" ? "text/csv; charset=utf-8" : "application/json");

/** `photos`: where each picture in the samples ended up in this build, by its place in the project. */
export function startDemo({ load, photos = {} }) {
  if (globalThis.__brdrsDemo) return;
  globalThis.__brdrsDemo = true;
  const realFetch = globalThis.fetch.bind(globalThis), RealXHR = globalThis.XMLHttpRequest;
  let table; const samples = () => (table ??= load().then((parts) => Object.assign({}, ...parts.map((p) => p.default))));
  const byName = Object.fromEntries(Object.entries(photos).map(([at, url]) => [at.split("/").pop(), url]));
  // The samples point at pictures on the computer they were written on.
  const shown = (said) => said.replace(/http:\/\/localhost:46\d\d(\/[^"'\s)\\<&]*)?/g, (_, at = "/") => photos[`..${at}`] ?? byName[at.split("/").pop()] ?? at);
  const files = new Map(); // what was uploaded, so previews show it

  const full = (url) => new URL(typeof url === "string" ? url : (url.url ?? String(url)), location.href);
  const outside = (u) => /^https?:$/.test(u.protocol) && u.origin !== location.origin && !MAPS.test(u.href);
  const parse = (b) => { if (b instanceof FormData) return Object.fromEntries(b); try { return typeof b === "string" && b ? JSON.parse(b) : {}; } catch { return {}; } };

  async function reply(u, method, rawBody, headers = {}) {
    if (u.pathname.endsWith("/upload-image")) return { status: 200, body: { uploadResult: { Location: `${HOME}/file/${encodeURIComponent(u.searchParams.get("fileName") ?? "file")}` } } }; // the website's own upload service
    if (u.origin !== HOME) return { status: 503, body: { success: false, message: "This is a demo, so it doesn’t connect to anything." } };
    const [, app, ...rest] = u.pathname.split("/"), route = `/${rest.join("/")}`, query = Object.fromEntries(u.searchParams);
    if (app === "upload" && method === "PUT") { files.set(query.key, [...(files.get(query.key) ?? []), [route, rawBody]]); return { status: 200, body: {} }; }
    const got = answer(app, app === "upload" ? {} : await samples(), { method, route, query, body: parse(rawBody), headers, home: `${HOME}/upload` });
    if (app === "upload" && got.body.data?.Location) {
      const key = parse(rawBody).fileKey, parts = (files.get(key) ?? []).sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true })).map((p) => p[1]);
      got.body.data.Location = URL.createObjectURL(new Blob(parts, { type: parts[0]?.type })); files.delete(key);
    }
    if (got.missed) console.info("Demo has no sample for", got.missed);
    return JSON.parse(shown(JSON.stringify(got))); // a fresh copy, so pages can't change the samples
  }

  globalThis.fetch = async (input, init = {}) => {
    const u = full(input), req = typeof input === "object" && "method" in input ? input : null;
    if (!outside(u)) return realFetch(input, init);
    if ((init.signal ?? req?.signal)?.aborted) throw new DOMException("Aborted", "AbortError");
    const got = await reply(u, (init.method ?? req?.method ?? "GET").toUpperCase(), init.body ?? (req ? await req.clone().text() : undefined), Object.fromEntries(new Headers(init.headers ?? req?.headers)));
    return new Response(text(got.body), { status: got.status, headers: { "Content-Type": kind(got.body), ETag: '"demo"' } });
  };

  // Uploads and some older pages use XMLHttpRequest. Same rules, same answers.
  globalThis.XMLHttpRequest = class extends EventTarget {
    static UNSENT = 0; static OPENED = 1; static HEADERS_RECEIVED = 2; static LOADING = 3; static DONE = 4;
    constructor() {
      super(); this.upload = new EventTarget(); this.readyState = 0; this.status = 0; this.statusText = ""; this.responseText = ""; this.response = ""; this.responseType = ""; this.responseURL = ""; this.timeout = 0; this.withCredentials = false; this.sent = {};
    }
    open(method, url, ...rest) {
      this.method = method.toUpperCase(); this.to = full(url);
      if (!outside(this.to)) { // our own files: hand over to the browser's own version
        const x = new RealXHR(); this.real = x;
        for (const t of ["readystatechange", "load", "loadend", "error", "abort", "progress", "timeout"]) x.addEventListener(t, (e) => { for (const k of ["readyState", "status", "statusText", "response", "responseURL"]) this[k] = x[k]; if (!x.responseType || x.responseType === "text") this.responseText = x.responseText; this.tell(this, t, e); });
        x.open(method, url, ...rest); return;
      }
      this.readyState = 1; this.tell(this, "readystatechange");
    }
    tell(on, type, from = {}) { const e = new ProgressEvent(type, { lengthComputable: !!from.total, loaded: from.loaded ?? 0, total: from.total ?? 0 }); on[`on${type}`]?.call(on, e); on.dispatchEvent(e); }
    setRequestHeader(k, v) { this.sent[k.toLowerCase()] = v; this.real?.setRequestHeader(k, v); }
    getResponseHeader(k) { return this.real ? this.real.getResponseHeader(k) : ({ etag: '"demo"', "content-type": "application/json" })[k.toLowerCase()] ?? null; }
    getAllResponseHeaders() { return this.real ? this.real.getAllResponseHeaders() : 'content-type: application/json\r\netag: "demo"\r\n'; }
    overrideMimeType() {}
    abort() { if (this.real) return this.real.abort(); if (this.readyState === 4) return; this.stopped = true; this.tell(this, "abort"); this.tell(this, "loadend"); }
    async send(body) {
      if (this.real) { this.real.responseType = this.responseType; this.real.timeout = this.timeout; this.real.send(body); return; }
      const total = body?.size ?? body?.length ?? 0;
      const got = await reply(this.to, this.method, body, this.sent);
      if (this.stopped) return;
      if (total) { this.tell(this.upload, "progress", { loaded: total, total }); this.tell(this.upload, "load", { loaded: total, total }); }
      this.status = got.status; this.statusText = got.status === 200 ? "OK" : "Error"; this.responseURL = this.to.href;
      const said = text(got.body);
      this.response = this.responseType === "json" ? got.body : this.responseType === "blob" ? new Blob([said], { type: kind(got.body) }) : said;
      if (!this.responseType || this.responseType === "text") this.responseText = said;
      this.readyState = 4; this.tell(this, "readystatechange"); this.tell(this, "load", { loaded: total, total }); this.tell(this, "loadend", { loaded: total, total });
    }
  };
  navigator.sendBeacon = () => true;
  note();
}

/** A small note, so nobody mistakes the demo for the real thing. */
function note() {
  const KEY = "brdrs-demo-note"; let hide; try { hide = sessionStorage.getItem(KEY); } catch { hide = null; }
  const put = () => {
    const el = document.createElement("div"); el.setAttribute("role", "note");
    el.style.cssText = "position:fixed;z-index:2147483000;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));translate:-50% 0;display:flex;align-items:center;gap:6px;width:max-content;max-width:calc(100vw - 24px);padding:6px 6px 6px 18px;border-radius:26px;background:#fff;color:#0b0c10;font:600 13.5px/1.35 Inter,system-ui,sans-serif;box-shadow:0 8px 30px rgb(0 0 0/.35)";
    const t = document.createElement("span"); t.textContent = "Demo with made-up data. Any email and password will sign you in, so don’t use your real one.";
    const b = document.createElement("button"); b.type = "button"; b.textContent = "Got it";
    b.style.cssText = "flex:none;min-height:36px;padding:0 16px;border:0;border-radius:99px;background:#0b0c10;color:#fff;font:inherit;cursor:pointer";
    // The full note would cover buttons at the foot of a page, so it folds into a tab on the left edge at the first press or after eight seconds.
    const tab = document.createElement("button"); tab.type = "button"; tab.textContent = "Demo"; tab.setAttribute("aria-label", "This is a demo with made-up data. Show the note");
    tab.style.cssText = "position:fixed;z-index:2147483000;left:0;top:62%;padding:12px 4px;border:0;border-radius:0 9px 9px 0;background:#fff;color:#0b0c10;font:700 12px/1 Inter,system-ui,sans-serif;writing-mode:vertical-rl;rotate:180deg;cursor:pointer;box-shadow:0 4px 16px rgb(0 0 0/.3)";
    tab.style.borderRadius = "9px 0 0 9px"; // turned round, so the rounded side faces the page
    let timer = 0;
    const fold = (e) => { if (e?.target instanceof Node && el.contains(e.target)) return; clearTimeout(timer); removeEventListener("pointerdown", fold, true); el.remove(); document.body.append(tab); try { sessionStorage.setItem(KEY, "1"); } catch { /* it just shows again */ } };
    const open = () => { tab.remove(); document.body.append(el); timer = setTimeout(fold, 8000); addEventListener("pointerdown", fold, true); };
    b.onclick = () => fold(); tab.onclick = open;
    el.append(t, b); if (hide) document.body.append(tab); else open();
  };
  if (document.readyState === "complete") setTimeout(put, 600); else addEventListener("load", () => setTimeout(put, 600), { once: true });
}
