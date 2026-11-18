import { useEffect, useState } from "react";

/** Copies text and reports "copied" for a couple of seconds. */
export function useCopy(resetAfterMs = 2000) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), resetAfterMs);
    return () => clearTimeout(timer);
  }, [copied, resetAfterMs]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard access can be blocked; the link stays visible to copy by hand.
      setCopied(false);
    }
  };

  return { copied, copy };
}
