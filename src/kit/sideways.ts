/* Left and right arrows for every row that scrolls sideways, for people whose mouse can't scroll that way. It finds the rows
   itself, so a new row needs nothing extra. Touch screens don't get arrows, because swiping already works there (see the CSS).
   A row that brings its own arrows says so with data-arrows="own". The same file is in all three portals and the website,
   loaded once where each app starts. */
import "./sideways.css";

type Side = {
  box: HTMLElement;
  sized: ResizeObserver;
  stuck: boolean;
  gap: number;
};
const rows = new Map<HTMLElement, Side>();
const SKIP =
  "textarea,input,select,dialog,[data-arrows=own],.leaflet-container,.leaflet-container *";
const ICON = { left: "M15 5l-7 7 7 7", right: "M9 5l7 7-7 7" };

function button(row: HTMLElement, way: "left" | "right") {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.way = way;
  // Keyboard users already move through the row itself with Tab, so the arrows don't add two more stops.
  b.tabIndex = -1;
  b.setAttribute("aria-label", `Scroll ${way}`);
  b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[way]}"/></svg>`;
  b.addEventListener("click", () => {
    const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
    row.scrollBy({
      left: (way === "left" ? -0.8 : 0.8) * row.clientWidth,
      behavior: calm ? "auto" : "smooth",
    });
  });
  return b;
}

function place(row: HTMLElement, s: Side) {
  const far = row.scrollWidth - row.clientWidth,
    more = far > 8 && row.clientHeight > 24;
  const left = more && row.scrollLeft > 4,
    right = more && row.scrollLeft < far - 4;
  s.box.toggleAttribute("data-left", left);
  s.box.toggleAttribute("data-right", right);
  const short = row.offsetHeight < 90;
  s.box.toggleAttribute("data-short", short);
  // The fade would also hide a button that floats over the page from inside the row, so such a row goes without.
  const floats =
    short &&
    [...row.children].some((x) => getComputedStyle(x).position === "fixed");
  const fade =
    short && !floats
      ? `${left ? "left " : ""}${right ? "right" : ""}`.trim()
      : "";
  if (fade) row.dataset.fade = fade;
  else delete row.dataset.fade;
  // A row that runs to the edge of the screen has padding there. The arrows line up with the page instead of the screen's edge.
  const c = getComputedStyle(row),
    least = short ? 4 : 10;
  for (const [name, pad] of [
    ["--from", c.paddingLeft],
    ["--to", c.paddingRight],
  ] as const) {
    const at = `${Math.max(least, parseFloat(pad) - 8)}px`;
    s.box.style.setProperty(name, at);
    row.style.setProperty(name, at);
  }
  s.box.style.width = `${row.offsetWidth}px`;
  s.box.style.setProperty("--h", `${row.offsetHeight}px`);
  s.box.style.left = s.stuck ? "" : `${row.offsetLeft}px`;
  if (!s.stuck) s.box.style.top = `${row.offsetTop}px`;
}

function add(row: HTMLElement, sticky: boolean, top: string) {
  const box = document.createElement("div");
  box.className = "sideways";
  box.append(button(row, "left"), button(row, "right"));
  const s: Side = {
    box,
    stuck: sticky,
    gap: 0,
    sized: new ResizeObserver(() => rows.has(row) && place(row, s)),
  };
  if (sticky) {
    // The arrows stick to the top of the screen together with their row.
    box.dataset.stuck = "";
    row.before(box);
    const was = row.style.position;
    row.style.position = box.style.position = "static";
    s.gap = row.offsetTop - box.offsetTop;
    const shift = row.offsetLeft - box.offsetLeft;
    row.style.position = was;
    box.style.position = "";
    box.style.top = `${parseFloat(top) - s.gap}px`;
    box.style.transform = `translate(${shift}px,${s.gap}px)`;
  } else row.parentElement!.append(box);
  rows.set(row, s);
  s.sized.observe(row);
  row.addEventListener(
    "scroll",
    () => {
      const now = rows.get(row);
      if (now) place(row, now);
    },
    { passive: true },
  );
  place(row, s);
}

function drop(row: HTMLElement, s: Side) {
  s.sized.disconnect();
  s.box.remove();
  delete row.dataset.fade;
  row.style.removeProperty("--from");
  row.style.removeProperty("--to");
  rows.delete(row);
}

function look() {
  rows.forEach((s, row) => {
    if (
      !row.isConnected ||
      !s.box.isConnected ||
      s.box.parentElement !== row.parentElement
    )
      drop(row, s);
  });
  for (const el of document.body.getElementsByTagName("*")) {
    if (
      !(el instanceof HTMLElement) ||
      !el.clientWidth ||
      el.scrollWidth - el.clientWidth <= 8 ||
      rows.has(el) ||
      el.matches(SKIP)
    )
      continue;
    const c = getComputedStyle(el);
    if (!/auto|scroll/.test(c.overflowX)) continue;
    // Something that mainly scrolls up and down only counts when it holds a table.
    if (
      el.scrollHeight - el.clientHeight > 8 &&
      /auto|scroll/.test(c.overflowY) &&
      !el.querySelector("table")
    )
      continue;
    add(el, c.position === "sticky", c.top);
  }
  rows.forEach((s, row) => place(row, s));
}

let due = 0;
const soon = () => {
  due ||= window.setTimeout(() => {
    due = 0;
    look();
  }, 180);
};

function start() {
  look();
  new MutationObserver(soon).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["open", "hidden"],
  });
  addEventListener("resize", soon, { passive: true });
  document.addEventListener("load", soon, true);
  // At the end of its section a stuck row slides away; its arrows go with it.
  addEventListener(
    "scroll",
    () =>
      rows.forEach((s, row) => {
        if (s.stuck)
          s.box.toggleAttribute(
            "data-gone",
            Math.abs(
              row.getBoundingClientRect().top -
                s.box.getBoundingClientRect().top,
            ) > 3,
          );
      }),
    { passive: true },
  );
}
// Waits until the app has drawn itself once, so nothing is added while the page is still being put together.
if (typeof document !== "undefined") {
  const wait = () => window.setTimeout(start, 600);
  if (document.readyState === "complete") wait();
  else addEventListener("load", wait, { once: true });
}
