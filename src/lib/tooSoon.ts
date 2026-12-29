let last = -Infinity;
/** A quick second press lands before the form has gone, and would send the same thing twice. True means skip it. */
export function tooSoon() {
  const now = performance.now(),
    soon = now - last < 500;
  last = now;
  return soon;
}
