const DAY_MS = 86_400_000;

const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});

/** ₦580,000 */
export const formatNaira = (amount: number) => naira.format(amount);

const trimDecimal = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(1);

/** ₦580k, ₦1.2m */
export function formatNairaShort(amount: number) {
  if (amount >= 1_000_000) return `₦${trimDecimal(amount / 1_000_000)}m`;
  if (amount >= 1_000) return `₦${trimDecimal(amount / 1_000)}k`;
  return `₦${amount}`;
}

/** "200000" → "200,000"; anything that isn't digits is dropped. */
export const groupDigits = (digits: string) =>
  digits ? Number(digits).toLocaleString("en-US") : "";

export const onlyDigits = (value: string) => value.replace(/\D/g, "");

/** Reads YYYY-MM-DD as a local date, so it never shifts a day by timezone. */
export function parseISODate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function toISODate(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Whole days from today until the date; negative once it has passed. */
export const daysUntil = (isoDate: string) =>
  Math.round(
    (parseISODate(isoDate).getTime() - startOfToday().getTime()) / DAY_MS,
  );

const monthDay = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});
const weekdayMonthDay = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
});

/** "Nov 30" */
export const formatShortDate = (isoDate: string) =>
  monthDay.format(parseISODate(isoDate));

/** "Mon, Nov 30" */
export const formatWeekdayDate = (isoDate: string) =>
  weekdayMonthDay.format(parseISODate(isoDate));

/**
 * "Dec 18 – 28, 2026", "Nov 28 – Dec 3, 2026", "Dec 28, 2026 – Jan 3, 2027".
 * Without the year: "Dec 18 – 28".
 */
export function formatDateRange(
  start: string | null,
  end: string | null,
  { withYear = true } = {},
) {
  if (!start || !end) return "Dates not set";
  const from = parseISODate(start);
  const to = parseISODate(end);
  const sameYear = from.getFullYear() === to.getFullYear();
  const sameMonth = sameYear && from.getMonth() === to.getMonth();
  const year = withYear ? `, ${to.getFullYear()}` : "";

  if (!sameYear && withYear) {
    return `${monthDay.format(from)}, ${from.getFullYear()} – ${monthDay.format(to)}, ${to.getFullYear()}`;
  }
  const tail = sameMonth ? String(to.getDate()) : monthDay.format(to);
  return `${monthDay.format(from)} – ${tail}${year}`;
}

/** "Now", "5m ago", "2h ago", "3d ago", "Never" */
export function formatTimeAgo(iso: string | null) {
  if (!iso) return "Never";
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 5) return "Now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** Same as formatTimeAgo, without the "ago": "2h", "1d". */
export const formatAge = (iso: string) =>
  formatTimeAgo(iso).replace(" ago", "").replace("Now", "now");

const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

/** "11:02", from an ISO timestamp. */
export const formatClock = (iso: string) => clock.format(new Date(iso));

/** "Today", "Yesterday" or "Mon, Nov 16", from an ISO timestamp. */
export function formatDayLabel(iso: string) {
  const day = toISODate(new Date(iso));
  const diff = daysUntil(day);
  if (diff === 0) return "Today";
  if (diff === -1) return "Yesterday";
  return formatWeekdayDate(day);
}

/** "Chioma Eze" → "Chioma"; first names in chat and splits. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0];

/** "Chioma Eze" → "Chioma E." */
export function shortName(name: string) {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0]}.` : first;
}

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

/** "1 member", "3 members" */
export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;
