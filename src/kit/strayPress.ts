/* When a panel closes, a quick second press lands on whatever was underneath it, and could change something nobody meant to
   touch. This drops that press. It only acts when the same spot is pressed again straight away and a different control is
   there by then, so pressing one button several times still works. The same file is in all three portals and the website,
   loaded once where each app starts. */
const SOON = 400,
  NEAR = 12;
const CONTROLS =
  "button,a,input,select,textarea,summary,tr,[role=button],[role=radio],[role=switch],[role=tab]";
let last: { on: Element; at: number; x: number; y: number } | null = null;

function click(e: MouseEvent) {
  // Presses made by code, such as arrow keys moving through choices.
  if (!e.isTrusted || !(e.target instanceof Element)) return;
  // A label passes its press on to its field, so the two count as one control.
  const on =
    e.target.closest("label")?.control ??
    e.target.closest(CONTROLS) ??
    e.target;
  const at = performance.now(),
    { clientX: x, clientY: y } = e;
  // Keyboard presses have no position worth comparing.
  const near =
    e.detail === 0 || (!!last && Math.hypot(x - last.x, y - last.y) < NEAR);
  if (last && last.on !== on && at - last.at < SOON && near) {
    e.preventDefault();
    e.stopImmediatePropagation();
    last.at = at; // still the same burst
    return;
  }
  last = { on, at, x, y };
}
function key(e: KeyboardEvent) {
  // Someone who tabbed to the next control means to press it, however quick they are.
  if (e.key !== "Enter" && e.key !== " ") last = null;
  // Holding Enter down would press a button thirty times a second. New lines in a text box are fine.
  else if (
    e.repeat &&
    e.key === "Enter" &&
    e.target instanceof HTMLElement &&
    !e.target.isContentEditable &&
    !(e.target instanceof HTMLTextAreaElement)
  )
    e.preventDefault();
}
if (typeof document !== "undefined") {
  document.addEventListener("click", click, true);
  document.addEventListener("keydown", key, true);
}
