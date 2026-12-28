import { isEmail } from "../lib";

export interface Row {
  name: string;
  email: string;
  bad: string | null;
}

const cells = (line: string) =>
  [...line.matchAll(/("([^"]|"")*"|[^,;\t]*)([,;\t]|$)/g)]
    .map((m) => m[1].replace(/^"|"$/g, "").replace(/""/g, '"').trim())
    .filter((c, i, all) => c || i < all.length - 1);

/** Reads a pasted list or a CSV: any order, with or without a heading row. */
export function parseList(text: string, known: Set<string>): Row[] {
  const seen = new Set<string>();
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map(cells)
    .filter(
      (c, i) =>
        i > 0 ||
        c.some((x) => x.includes("@")) ||
        !c.some((x) => /^(name|e-?mail)/i.test(x)),
    )
    .map((c) => {
      const email = (c.find((x) => x.includes("@")) ?? "").toLowerCase();
      const name = c.find((x) => x && !x.includes("@")) ?? "";
      const bad = !email
        ? "No email"
        : !isEmail(email)
          ? "Check this email"
          : seen.has(email)
            ? "Listed twice"
            : known.has(email)
              ? "Already has a ticket"
              : null;
      seen.add(email);
      return { name, email, bad };
    });
}
