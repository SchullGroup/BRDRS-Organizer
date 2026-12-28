import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

interface ToastProps {
  message: string;
  /** A button beside the message, like Undo. */
  action?: { label: string; onClick: () => void };
  onClose: () => void;
  /** How long it stays, in ms, while the pointer or focus isn't on it. */
  duration?: number;
}

/**
 * A short confirmation at the bottom of the screen. It closes by itself,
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
    <div className="k-toasts">
      <div
        role="status"
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        className="k-toast"
      >
        <span className="min-w-0">{message}</span>
        {action && (
          <button
            type="button"
            onClick={() => {
              action.onClick();
              onClose();
            }}
          >
            {action.label}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
};
