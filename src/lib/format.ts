import type { Currency } from "@/types/trip";

const DAY_MS = 86_400_000;

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  NGN: "₦",
  GHS: "GH₵",
  KES: "KSh",
  ZAR: "R",
  RWF: "FRw",
  TTD: "TT$",
  JMD: "J$",
  BBD: "Bds$",
  XCD: "EC$",
  USD: "$",
  GBP: "£",
  EUR: "€",
  CAD: "CA$",
};

/** For choosing from a list, where a code on its own means little. */
export const CURRENCY_NAMES: Record<Currency, string> = {
  NGN: "Nigerian naira",
  GHS: "Ghanaian cedi",
  KES: "Kenyan shilling",
  ZAR: "South African rand",
  RWF: "Rwandan franc",
  TTD: "Trinidad and Tobago dollar",
  JMD: "Jamaican dollar",
  BBD: "Barbados dollar",
  XCD: "East Caribbean dollar",
  USD: "US dollar",
  GBP: "British pound",
  EUR: "Euro",
  CAD: "Canadian dollar",
};

const wholeNumber = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});
const twoDecimals = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ₦580,000, $1,200, $12.50: decimals only when there are some. */
export function formatMoney(amount: number, currency: Currency) {
  const size = Math.round(Math.abs(amount) * 100) / 100;
  const format = Number.isInteger(size) ? wholeNumber : twoDecimals;
  return `${amount < 0 && size ? "-" : ""}${CURRENCY_SYMBOLS[currency]}${format.format(size)}`;
}

/** "+₦24,000", "−₦24,000" or "₦0" */
export function formatSignedMoney(amount: number, currency: Currency) {
  const size = formatMoney(Math.abs(amount), currency);
  if (size === formatMoney(0, currency)) return size;
  return `${amount > 0 ? "+" : "−"}${size}`;
}

const trimDecimal = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(1);

/** ₦580k, $1.2m */
export function formatMoneyShort(amount: number, currency: Currency) {
  const symbol = CURRENCY_SYMBOLS[currency];
  if (amount >= 1_000_000) {
    return `${symbol}${trimDecimal(amount / 1_000_000)}m`;
  }
  if (amount >= 1_000) return `${symbol}${trimDecimal(amount / 1_000)}k`;
  return `${symbol}${wholeNumber.format(amount)}`;
}

/** "200000" → "200,000"; anything that isn't digits is dropped. */
export const groupDigits = (digits: string) =>
  digits ? Number(digits).toLocaleString("en-US") : "";

export const onlyDigits = (value: string) => value.replace(/\D/g, "");

/** What's typed into an amount field: "₦1,250.505" → "1250.50" */
export function cleanAmount(value: string) {
  const [whole, ...decimals] = value.replace(/[^\d.]/g, "").split(".");
  return decimals.length ? `${whole}.${decimals.join("").slice(0, 2)}` : whole;
}

/** "1250.5" → "1,250.5", to show an amount as it's typed. */
export function groupAmount(amount: string) {
  const [whole, decimals] = amount.split(".");
  return decimals === undefined
    ? groupDigits(whole)
    : `${groupDigits(whole)}.${decimals}`;
}

/** The number in an amount field; NaN when it's empty or not a number. */
export const parseAmount = (amount: string) =>
  /^(\d+\.?\d*|\.\d+)$/.test(amount) ? Number(amount) : NaN;

/** Amounts have two decimals at most, so that's how closely they compare. */
export const sameAmount = (a: number, b: number) =>
  Math.round(a * 100) === Math.round(b * 100);

/** Reads YYYY-MM-DD as a local date, so it never shifts a day by timezone. */
export function parseISODate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function toISODate(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The local day a timestamp falls on, YYYY-MM-DD. */
export const localDay = (iso: string) => toISODate(new Date(iso));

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

/** "240 KB", "1.1 MB" */
export function formatFileSize(bytes: number) {
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** "Ada", "Ada and Kwame", "Ada, Kwame and Yusuf", "Ada, Kwame and 3 others" */
export function listNames(names: string[], max = 3) {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length > max) {
    const shown = names.slice(0, max - 1);
    return `${shown.join(", ")} and ${plural(names.length - shown.length, "other")}`;
  }
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
