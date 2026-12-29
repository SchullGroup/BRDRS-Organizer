import { useRef, type ReactNode, type SyntheticEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import "../portal.css";
import { secondPress, useJustOpened } from "@/kit/overlay";

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** `wide` for tables and long forms, `slim` for a single question. */
  className?: string;
}

/** Looks like the kit's sheet, and comes up from the bottom on a phone. */
export const Dialog = ({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: DialogProps) => {
  /** What to go back to: Radix only knows when it has its own trigger. */
  const opener = useRef<Element | null>(null);
  const justOpened = useJustOpened(open);
  /** It stays on screen while it fades out, and a quick second press must not send the same thing again. Nor may the
      second half of the press that opened it close it. */
  const deaf = (e: SyntheticEvent) => {
    if (open && !justOpened()) return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="o-veil" />
        <DialogPrimitive.Content
          // Without a description, tell Radix there's nothing to point to.
          {...(description ? {} : { "aria-describedby": undefined })}
          // Pressing Undo on a message isn't a click away from here, and nor is the second half of a double press.
          onInteractOutside={(e) => {
            const at = e.detail.originalEvent.target;
            if (
              secondPress() ||
              (at instanceof Element && at.closest(".k-toasts"))
            )
              e.preventDefault();
          }}
          onOpenAutoFocus={(e) => {
            opener.current = document.activeElement;
            // With a mouse or keyboard, start in the first box to fill in, not on Close. On a phone that would throw the
            // keyboard up over the form.
            const first =
              e.currentTarget instanceof HTMLElement &&
              matchMedia("(hover: hover)").matches &&
              e.currentTarget.querySelector<HTMLElement>(
                "input:not([type=file],[type=checkbox],[type=radio],:disabled),textarea:not(:disabled)",
              );
            if (!first) return;
            e.preventDefault();
            first.focus();
          }}
          onCloseAutoFocus={() => {
            if (opener.current instanceof HTMLElement) opener.current.focus();
          }}
          onClickCapture={deaf}
          onSubmitCapture={deaf}
          className={cn("o-dialog", className)}
        >
          <DialogPrimitive.Title>{title}</DialogPrimitive.Title>
          {description && (
            <DialogPrimitive.Description asChild>
              <div className="about">{description}</div>
            </DialogPrimitive.Description>
          )}
          <DialogPrimitive.Close className="k-x" aria-label="Close">
            <X aria-hidden />
          </DialogPrimitive.Close>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};
