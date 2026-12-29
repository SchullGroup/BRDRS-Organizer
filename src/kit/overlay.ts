import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from "react";

/* Behaviour every dialog, message and file picker shares. The same file is in all three portals and the website. */

let last = -Infinity,
  before = -Infinity;
if (typeof document !== "undefined")
  document.addEventListener(
    "pointerdown",
    (e) => {
      before = last;
      last = e.timeStamp;
    },
    true,
  );
/** True for the second half of a double press. It lands beside a panel the first half has just opened, and shouldn't close it. */
export const secondPress = () => last - before < 400;

const off = (d: HTMLElement, e: { clientX: number; clientY: number }) => {
  const r = d.getBoundingClientRect();
  return (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  );
};
/** Says whether a dialog has only just opened. A second press within that time was meant for the button that opened it. */
export function useJustOpened(open: boolean) {
  const since = useRef(0);
  useEffect(() => {
    if (open) since.current = performance.now();
  }, [open]);
  return () => performance.now() - since.current < 400;
}

/** Closes a dialog when someone clicks beside it. Both the press and the release have to be outside, so selecting text or
    clicking the dialog's own edge never throws away what they typed. Its first moments ignore every click: the second half
    of a double press could otherwise close it again, or press a "Refund" button that has just appeared under the pointer. */
export function useDialogClicks(open: boolean, onClose: () => void) {
  const pressed = useRef(false),
    justOpened = useJustOpened(open);
  return {
    onClickCapture: (e: MouseEvent<HTMLDialogElement>) => {
      if (justOpened()) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    onPointerDown: (e: PointerEvent<HTMLDialogElement>) => {
      pressed.current = e.target === e.currentTarget && off(e.currentTarget, e);
    },
    onClick: (e: MouseEvent<HTMLDialogElement>) => {
      if (
        pressed.current &&
        e.target === e.currentTarget &&
        off(e.currentTarget, e)
      )
        onClose();
      pressed.current = false;
    },
  };
}

/** The dialog on top, if there is one. Nothing outside it can be pressed, so messages with an Undo have to go inside it. */
export function useTopDialog(on: boolean) {
  const [top, setTop] = useState<Element | null>(null);
  useEffect(() => {
    if (!on) return;
    const look = () =>
      setTop(
        [...document.querySelectorAll("dialog[open]")]
          .filter((d) => d.matches(":modal"))
          .pop() ?? null,
      );
    look();
    const eye = new MutationObserver(look);
    eye.observe(document.body, {
      attributes: true,
      attributeFilter: ["open"],
      childList: true,
      subtree: true,
    });
    return () => eye.disconnect();
  }, [on]);
  return on && top?.isConnected ? top : null;
}

/** The one file picker someone is dragging over: its label, or the box it sits directly in. Never a neighbour's. */
function pickerAt(target: EventTarget | null) {
  const isPicker = (x: Element | null): x is HTMLInputElement =>
    x instanceof HTMLInputElement && x.type === "file";
  for (
    let el = target instanceof Element ? target : null;
    el && !el.matches("dialog, main, body");
    el = el.parentElement
  ) {
    const own = el instanceof HTMLLabelElement ? el.control : el;
    const input = isPicker(own) ? own : [...el.children].find(isPicker);
    if (!input) continue;
    const alone =
      own === input || el.querySelectorAll("input[type=file]").length === 1;
    return alone && !input.disabled ? { box: el, input } : null;
  }
  return null;
}
const fits = (file: File, accept: string) =>
  !accept.trim() ||
  accept
    .toLowerCase()
    .split(",")
    .map((a) => a.trim())
    .some((a) =>
      a.startsWith(".")
        ? file.name.toLowerCase().endsWith(a)
        : a.endsWith("/*")
          ? file.type.startsWith(a.slice(0, -1))
          : file.type === a,
    );
/**
 * Lets people drag files from their computer onto any file picker. A file dropped anywhere else is ignored, because the
 * browser would open it and leave the page. Pickers with their own drop handling are left alone.
 */
export function watchFileDrops(refuse: (text: string) => void) {
  let lit: Element | null = null;
  const light = (el: Element | null) => {
    if (el === lit) return;
    lit?.removeAttribute("data-over");
    el?.setAttribute("data-over", "");
    lit = el;
  };
  const files = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
  const over = (e: DragEvent) => {
    if (!files(e) || e.defaultPrevented) return light(null);
    e.preventDefault();
    const at = pickerAt(e.target);
    if (e.dataTransfer) e.dataTransfer.dropEffect = at ? "copy" : "none";
    light(at?.box ?? null);
  };
  const drop = (e: DragEvent) => {
    light(null);
    if (!files(e) || e.defaultPrevented) return;
    e.preventDefault();
    const at = pickerAt(e.target),
      all = [...(e.dataTransfer?.files ?? [])];
    if (!at || !all.length) return;
    const good = all
      .filter((f) => fits(f, at.input.accept))
      .slice(0, at.input.multiple ? undefined : 1);
    if (!good.length)
      return refuse(
        all.length > 1
          ? "Those kinds of file don’t work here"
          : "That kind of file doesn’t work here",
      );
    const put = new DataTransfer();
    good.forEach((f) => put.items.add(f));
    at.input.files = put.files;
    at.input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const leave = (e: DragEvent) => {
    if (!e.relatedTarget) light(null);
  };
  document.addEventListener("dragover", over);
  document.addEventListener("drop", drop);
  document.addEventListener("dragleave", leave);
  return () => {
    document.removeEventListener("dragover", over);
    document.removeEventListener("drop", drop);
    document.removeEventListener("dragleave", leave);
  };
}

/** Opens and closes a panel. It starts in its first box where there's a mouse or keyboard (on a phone that would throw the
    keyboard up over the form), and gives focus back to where it was, however the panel went away. */
export function usePanel(
  ref: RefObject<HTMLDialogElement | null>,
  open: boolean,
) {
  useEffect(() => {
    const d = ref.current;
    if (!d || !open) return;
    const before = document.activeElement;
    if (!d.open) d.showModal();
    if (matchMedia("(hover: hover)").matches) {
      let box = [
        ...d.querySelectorAll<HTMLElement>(
          "input:not([type=file],[type=hidden],:disabled),textarea:not(:disabled),select:not(:disabled)",
        ),
      ].find((x) => x.getClientRects().length);
      if (box instanceof HTMLInputElement && box.type === "radio")
        box = d.querySelector<HTMLElement>("input[type=radio]:checked") ?? box;
      // Leave a long read alone: starting further down would scroll past it.
      if (box && box.getBoundingClientRect().bottom < innerHeight)
        box.focus({ preventScroll: true });
    }
    return () => {
      if (d.open) d.close();
      const now = document.activeElement;
      if (now && now !== document.body && !d.contains(now)) return;
      if (
        before instanceof HTMLElement &&
        before !== document.body &&
        before.isConnected
      )
        return before.focus({ preventScroll: true });
      // The button that opened it has gone, such as "Cancel booking" once it is cancelled: carry on from the page's title.
      requestAnimationFrame(() => {
        const title = document.querySelector<HTMLElement>("main h1");
        if (!title || document.activeElement !== document.body) return;
        title.tabIndex = -1;
        title.style.outline = "none";
        title.focus({ preventScroll: true });
      });
    };
  }, [ref, open]);
}

/** Result screens replace the form whose button was just pressed, which leaves the cursor nowhere. Start it on the message, so
    it is read out. Not on a page's first load, where "Skip to the page" comes first. */
export function useArrival<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (
      navigator.userActivation?.hasBeenActive &&
      document.activeElement === document.body
    )
      ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
}
