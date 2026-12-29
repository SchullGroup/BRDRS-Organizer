type Cell = string | number;

const cell = (value: Cell) => {
  // A name like "=SUM(…)" would run as a formula when the file is opened.
  const text =
    typeof value === "string" && /^[=+\-@\t\r]/.test(value)
      ? `'${value}`
      : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (rows: Cell[][]) =>
  rows.map((row) => row.map(cell).join(",")).join("\n");

/** Builds a CSV file from rows and starts the download. */
export const downloadCsv = (filename: string, rows: Cell[][]) =>
  downloadCsvText(filename, toCsv(rows));

/** Starts the download of a CSV file. */
export function downloadCsvText(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
