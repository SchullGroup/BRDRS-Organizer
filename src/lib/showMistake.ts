/** When something can't be saved yet, brings the first field marked as wrong into view and puts the cursor in it. On a phone it's often above the button. */
export function showMistake() {
  // Two frames: the marks have to be on the page first.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const top = [
        ...document.querySelectorAll<HTMLElement>(
          "dialog[open], [role=dialog]",
        ),
      ].at(-1);
      const on = top ?? document;
      const field = on.querySelector<HTMLElement>('[aria-invalid="true"]');
      field?.focus({ preventScroll: true });
      (field ?? on.querySelector(".err"))?.scrollIntoView({ block: "center" });
    }),
  );
}
