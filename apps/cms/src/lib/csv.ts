// Minimal dependency-free CSV parse/serialize. Handles quoted fields,
// embedded commas/newlines, and escaped double-quotes ("").

const BOM = "﻿";

export type CsvTable = {
  headers: string[];
  rows: Array<Record<string, string>>;
  warnings: string[];
  /** CSV record numbers, including the header and any skipped blank records. */
  rowNumbers: number[];
  errors: string[];
};

function parseRows(text: string): { rows: string[][]; errors: string[] } {
  const source = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let afterQuote = false;
  const errors: string[] = [];

  for (let i = 0; i < source.length; i++) {
    const char = source[i];

    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          afterQuote = true;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      if (field.length > 0 || afterQuote) {
        errors.push(`Row ${rows.length + 1} contains an unexpected quote. Quote the entire cell and escape inner quotes as two double quotes.`);
      }
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
      afterQuote = false;
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      afterQuote = false;
    } else {
      if (afterQuote) {
        errors.push(`Row ${rows.length + 1} contains text after a closing quote. Separate cells with a comma.`);
        afterQuote = false;
      }
      field += char;
    }
  }

  if (inQuotes) {
    errors.push(`Row ${rows.length + 1} has an unclosed quoted cell.`);
  }

  row.push(field);
  rows.push(row);

  // Drop a trailing empty row produced by a final newline.
  if (rows.length && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === "") {
    rows.pop();
  }

  return { rows, errors: [...new Set(errors)] };
}

/** De-dupes and names headers so no two columns collide when built into a row object. */
function normalizeHeaders(rawHeaders: string[]): string[] {
  const seen = new Set<string>();

  return rawHeaders.map((rawHeader, index) => {
    const trimmed = rawHeader.trim();
    const base = trimmed || `Column ${index + 1}`;
    let name = base;
    let suffix = 2;
    while (seen.has(name)) {
      name = `${base} (${suffix++})`;
    }
    seen.add(name);
    return name;
  });
}

export function parseCsv(text: string): CsvTable {
  const withoutBom = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const { rows: records, errors } = parseRows(withoutBom);

  if (records.length === 0) {
    return { headers: [], rows: [], warnings: [], rowNumbers: [], errors };
  }

  const headers = normalizeHeaders(records[0]);
  const warnings: string[] = [];
  const rowNumbers: number[] = [];
  const rows = records
    .slice(1)
    .map((cells, index) => ({ cells, number: index + 2 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ""))
    .map(({ cells, number }) => {
      rowNumbers.push(number);
      if (cells.length > headers.length) {
        warnings.push(`Row ${number} has ${cells.length} cells but there are only ${headers.length} columns; extra cells were ignored.`);
      }

      const row: Record<string, string> = {};
      headers.forEach((header, headerIndex) => {
        row[header] = cells[headerIndex] ?? "";
      });
      return row;
    });

  return { headers, rows, warnings, rowNumbers, errors };
}

const RISKY_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  if (typeof value === "number") {
    return String(value);
  }

  const text = value === null || value === undefined ? "" : String(value);
  // Neutralize formula injection: a leading =, +, -, @, tab, or CR would be
  // interpreted as a formula by Excel/Sheets when the cell is opened.
  const safe = RISKY_PREFIX.test(text) ? `'${text}` : text;

  return /["\r\n,]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const body = [headers, ...rows].map((cells) => cells.map(escapeCsvCell).join(",")).join("\n");
  return `${BOM}${body}`;
}
