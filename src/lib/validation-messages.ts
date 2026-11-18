/**
 * Plain-language validation messages.
 *
 * Zod's default messages are written for developers ("Invalid input: expected
 * string, received null"). These turn them into instructions an admin can act
 * on. Messages a schema author wrote ("End date must be after start date") are
 * left alone.
 */

const REQUIRED = "This field is required";
const INVALID = "This value isn't valid";

/** The parts of a Zod issue the wording depends on. */
interface IssueLike {
  code: string;
  expected?: string;
  /** Type of the value that was sent: "undefined", "null", "string", … */
  received?: string;
  origin?: string;
  minimum?: number;
  maximum?: number;
  inclusive?: boolean;
  /** Set when a length must be exactly the bound, e.g. z.string().length(3). */
  exact?: boolean;
  format?: string;
  divisor?: number;
}

const formatNumber = (value: number) => value.toLocaleString("en-US");

const isEmpty = (received?: string) =>
  received === "undefined" || received === "null";

function describeIssue(issue: IssueLike): string {
  switch (issue.code) {
    case "invalid_type":
      if (isEmpty(issue.received)) return REQUIRED;
      if (issue.expected === "int") return "Enter a whole number";
      if (["number", "bigint", "nan"].includes(issue.expected ?? "")) {
        return "Enter a number";
      }
      if (issue.expected === "date") return "Enter a valid date";
      return INVALID;

    case "invalid_value":
      return "Choose one of the options";

    case "too_small": {
      const min = issue.minimum ?? 0;
      switch (issue.origin) {
        case "string": {
          const length = issue.inclusive === false ? min + 1 : min;
          if (issue.exact && length > 1) {
            return `Enter exactly ${formatNumber(length)} characters`;
          }
          return length <= 1
            ? REQUIRED
            : `Enter at least ${formatNumber(length)} characters`;
        }
        case "array":
        case "set": {
          const count = issue.inclusive === false ? min + 1 : min;
          return count <= 1
            ? "Add at least one"
            : `Add at least ${formatNumber(count)}`;
        }
        case "number":
        case "int":
        case "bigint":
          return issue.inclusive === false
            ? `Enter a number greater than ${formatNumber(min)}`
            : `Enter ${formatNumber(min)} or more`;
        case "date":
          return "Choose a later date";
        case "file":
          return "This file is too small";
        default:
          return INVALID;
      }
    }

    case "too_big": {
      const max = issue.maximum ?? 0;
      switch (issue.origin) {
        case "string": {
          const length = issue.inclusive === false ? max - 1 : max;
          if (issue.exact) {
            return `Enter exactly ${formatNumber(length)} characters`;
          }
          return `Use ${formatNumber(length)} characters or fewer`;
        }
        case "array":
        case "set": {
          const count = issue.inclusive === false ? max - 1 : max;
          return `Add no more than ${formatNumber(count)}`;
        }
        case "number":
        case "int":
        case "bigint":
          return issue.inclusive === false
            ? `Enter a number less than ${formatNumber(max)}`
            : `Enter ${formatNumber(max)} or less`;
        case "date":
          return "Choose an earlier date";
        case "file":
          return "This file is too large";
        default:
          return INVALID;
      }
    }

    case "invalid_format":
      switch (issue.format) {
        case "email":
          return "Enter a valid email address, like name@example.com";
        case "url":
          return "Enter a full web address, starting with https://";
        // Ids come from pickers, so a bad one means nothing valid was picked.
        case "uuid":
        case "guid":
        case "cuid":
        case "cuid2":
        case "ulid":
        case "nanoid":
          return "Choose an option from the list";
        case "datetime":
        case "date":
          return "Enter a valid date";
        case "time":
          return "Enter a valid time";
        case "e164":
          return "Enter a phone number with its country code, like +1 246 555 0100";
        default:
          return "This isn't in the right format";
      }

    case "not_multiple_of":
      return issue.divisor === 1
        ? "Enter a whole number"
        : `Enter a multiple of ${formatNumber(issue.divisor ?? 1)}`;

    default:
      return INVALID;
  }
}

/**
 * For `z.config({ customError })`: replaces Zod's default wording on the
 * client. Messages set in a schema still win, as Zod applies those first.
 */
export function friendlyZodIssue(issue: {
  code?: string;
  input?: unknown;
  [key: string]: unknown;
}): string {
  const { input } = issue;
  const toNumber = (value: unknown) =>
    typeof value === "number" || typeof value === "bigint"
      ? Number(value)
      : value instanceof Date
        ? value.getTime()
        : undefined;
  return describeIssue({
    code: issue.code ?? "",
    expected: typeof issue.expected === "string" ? issue.expected : undefined,
    received:
      input === undefined ? "undefined" : input === null ? "null" : "value",
    origin: typeof issue.origin === "string" ? issue.origin : undefined,
    minimum: toNumber(issue.minimum),
    maximum: toNumber(issue.maximum),
    inclusive:
      typeof issue.inclusive === "boolean" ? issue.inclusive : undefined,
    exact: issue.exact === true,
    format: typeof issue.format === "string" ? issue.format : undefined,
    divisor: toNumber(issue.divisor),
  });
}

// Zod 4's English nouns for invalid_format, back to the format name.
const FORMAT_NOUNS: Record<string, string> = {
  "email address": "email",
  email: "email",
  url: "url",
  uuid: "uuid",
  guid: "guid",
  cuid: "cuid",
  cuid2: "cuid2",
  ulid: "ulid",
  nanoid: "nanoid",
  "iso datetime": "datetime",
  datetime: "datetime",
  "iso date": "date",
  date: "date",
  "iso time": "time",
  "e.164 number": "e164",
};

const SIZE_ORIGINS: Record<string, string> = {
  String: "string",
  Array: "array",
  Number: "number",
};

/**
 * Turns one message from the backend's validation errors into plain language.
 * The backend sends Zod 4's English messages; Zod 3's are handled too.
 */
export function friendlyServerMessage(message: string): string {
  const text = message.trim();
  if (!text) return INVALID;
  let match: RegExpMatchArray | null;

  // Zod 4: "Invalid input: expected string, received null"
  if ((match = text.match(/^Invalid input: expected (\w+), received (\w+)$/))) {
    return describeIssue({
      code: "invalid_type",
      expected: match[1],
      received: match[2],
    });
  }
  // Zod 4: literal or enum mismatch
  if (/^Invalid (input: expected|option: expected one of)/.test(text)) {
    return describeIssue({ code: "invalid_value" });
  }
  // Zod 4: "Too small: expected string to have >=1 characters",
  //        "Too big: expected number to be <=99"
  if (
    (match = text.match(
      /^Too (small|big): expected (\w+) to (?:have|be) (>=|>|<=|<)\s*(-?[\d.]+)/,
    ))
  ) {
    const bound = Number(match[4]);
    return describeIssue({
      code: match[1] === "small" ? "too_small" : "too_big",
      origin: match[2],
      inclusive: match[3].length === 2,
      ...(match[1] === "small" ? { minimum: bound } : { maximum: bound }),
    });
  }
  if ((match = text.match(/^Invalid number: must be a multiple of ([\d.]+)/))) {
    return describeIssue({
      code: "not_multiple_of",
      divisor: Number(match[1]),
    });
  }
  if (/^Invalid string: must /.test(text)) {
    return describeIssue({ code: "invalid_format", format: "regex" });
  }
  // Zod 3: "Required", "Expected number, received string"
  if (text === "Required") return REQUIRED;
  if ((match = text.match(/^Expected (\w+), received (\w+)$/))) {
    return describeIssue({
      code: "invalid_type",
      expected: match[1],
      received: match[2],
    });
  }
  // Zod 3: "String must contain at least 1 character(s)",
  //        "Number must be less than or equal to 99"
  if (
    (match = text.match(
      /^(String|Array|Number) must (?:contain|be) (at least|at most|greater than or equal to|greater than|less than or equal to|less than) (?:exactly )?(-?[\d.]+)/,
    ))
  ) {
    const small = /least|greater/.test(match[2]);
    const bound = Number(match[3]);
    return describeIssue({
      code: small ? "too_small" : "too_big",
      origin: SIZE_ORIGINS[match[1]],
      inclusive: !/^(greater|less) than$/.test(match[2]),
      ...(small ? { minimum: bound } : { maximum: bound }),
    });
  }
  if (/^Invalid enum value/.test(text)) {
    return describeIssue({ code: "invalid_value" });
  }
  // Zod 3 and 4: "Invalid email address", "Invalid URL", "Invalid uuid"
  if ((match = text.match(/^Invalid ([\w. ]+)$/))) {
    const format = FORMAT_NOUNS[match[1].toLowerCase()];
    if (format) return describeIssue({ code: "invalid_format", format });
  }
  // Anything else that reads like a type dump.
  if (
    /^Invalid input$|expected .+ received|^Unrecognized key|^Invalid (key|value) in /i.test(
      text,
    )
  ) {
    return INVALID;
  }
  // A message someone wrote on purpose.
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "countryId" → "country", "seatingChartUrl" → "seating chart". */
const humanize = (segment: string) =>
  segment
    .replace(/(?<=[a-z0-9])(Ids?|Urls?)$/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .trim() || segment;

/**
 * A readable name for a request path, for errors that can't be shown on a
 * field: "players.0.sortOrder" → "Sort order (players row 1)",
 * "tags.2" → "Tags, item 3".
 */
export function fieldLabel(path: string): string {
  const parts: { name: string; row?: number }[] = [];
  for (const segment of path.split(".").filter(Boolean)) {
    const last = parts[parts.length - 1];
    if (/^\d+$/.test(segment) && last && last.row === undefined) {
      last.row = Number(segment) + 1;
    } else {
      parts.push({ name: humanize(segment) });
    }
  }
  const field = parts.pop();
  if (!field) return "";
  const name = field.name.charAt(0).toUpperCase() + field.name.slice(1);
  const label = field.row ? `${name}, item ${field.row}` : name;
  const context = parts.map((part) =>
    part.row ? `${part.name} row ${part.row}` : part.name,
  );
  return context.length ? `${label} (${context.join(", ")})` : label;
}
