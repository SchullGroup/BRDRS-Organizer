import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CircleCheck } from "lucide-react";

interface ToastProps {
  message: string;
  /** A button beside the message, like Undo. */
  action?: { label: string; onClick: () => void };
  onClose: () => void;
  /** How long it stays, in ms, while the pointer or focus isn't on it. */
  duration?: number;
}

/**
 * A short confirmation in the corner of the screen. It closes by itself,
 * but waits while someone is pointing at it or has tabbed into it. Give it
 * a new `key` to show another message.
 */
export const Toast = ({
  message,
  action,
  onClose,
  duration = 6000,
}: ToastProps) => {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(onClose, duration);
    return () => window.clearTimeout(timer);
  }, [paused, duration, onClose]);

  return createPortal(
    <div
      role="status"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="fixed bottom-6 right-6 z-50 flex max-w-[calc(100vw-3rem)] items-center gap-3 rounded-xl bg-slate-900 py-3 pl-4 pr-3 text-sm text-white shadow-lg"
    >
      <CircleCheck aria-hidden className="size-5 shrink-0 text-green-400" />
      <span className="min-w-0">{message}</span>
      {action && (
        <button
          type="button"
          onClick={() => {
            action.onClick();
            onClose();
          }}
          className="ml-3 shrink-0 cursor-pointer rounded px-1 font-semibold text-blue-300 hover:text-blue-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          {action.label}
        </button>
      )}
    </div>,
    document.body,
  );
};
