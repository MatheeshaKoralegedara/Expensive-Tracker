import { CATEGORY_NAMES } from "./categories";
import { PAYMENT_METHODS } from "./payments";

/** Reads a file as text. Excel saves "Unicode text" as UTF-16, and older programs save Windows-1252. */
export function decode(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(buffer);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(buffer);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

function split(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    rows.push(row.map((c) => c.trim()));
    row = [];
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && !cell.trim()) {
      quoted = true;
      cell = "";
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else {
      cell += ch;
    }
  }
  if (cell || row.length) endRow();
  return rows.filter((r) => r.some(Boolean));
}

/** Rows of cells. The separator is the one that gives the most columns on the most rows. */
export function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const options = [",", ";", "\t"].map((delimiter) => {
    const rows = split(clean, delimiter);
    return { rows, score: rows.slice(0, 50).reduce((sum, r) => sum + r.length, 0) };
  });
  return options.reduce((best, o) => (o.score > best.score ? o : best)).rows;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export const DATE_FORMATS = [
  { value: "DMY", label: "Day first (31/12/2026)" },
  { value: "MDY", label: "Month first (12/31/2026)" },
  { value: "YMD", label: "Year first (2026-12-31)" },
];

/** "YYYY-MM-DD", or null. `format` decides what 05/12/2026 means; a month name needs no deciding. */
export function parseDate(text, format) {
  const parts = String(text).trim().split(/[\s/.,-]+/);
  if (parts.length < 3) return null;
  let day, month, year;
  const named = parts.slice(0, 3).findIndex((p) => MONTHS.includes(p.slice(0, 3).toLowerCase()) && /^[a-z]+$/i.test(p));
  if (named >= 0) {
    month = MONTHS.indexOf(parts[named].slice(0, 3).toLowerCase()) + 1;
    const rest = parts.slice(0, 3).filter((_, i) => i !== named);
    [day, year] = rest[0].length === 4 ? [rest[1], rest[0]] : rest;
  } else if (format === "YMD") {
    [year, month, day] = parts;
  } else {
    [day, month, year] = format === "DMY" ? parts : [parts[1], parts[0], parts[2]];
  }
  // A time can follow the date: "2026-12-31T10:15".
  day = String(day).split("T")[0];
  if (![day, month, year].every((n) => /^\d+$/.test(n)) || ![2, 4].includes(String(year).length)) return null;
  const [d, m, y] = [Number(day), Number(month), Number(year) + (String(year).length === 2 ? 2000 : 0)];
  const date = new Date(y, m - 1, d);
  if (y < 1970 || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Reads amounts such as "Rs. 1,250.00", "(500.00)", "-500", "1.250,50" and "500.00 DR".
 * Gives { value, negative, mark } where mark is "DR" (paid out), "CR" (received) or null; or null if it is no amount.
 */
export function parseAmount(text) {
  const raw = String(text).trim();
  const mark = (raw.match(/\b(DR|CR)\.?$/i)?.[1] || "").toUpperCase() || null;
  let digits = raw.replace(/\b(DR|CR)\.?$/i, "").replace(/rs\.?|lkr|[$€£\s]/gi, "");
  const negative = /^-|-$|^\(.*\)$/.test(digits);
  digits = digits.replace(/^[-+(]+|[-)]+$/g, "");
  // Decimal comma: "1.250,50" or "12,5", but "1,250" is a thousand.
  if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(digits)) digits = digits.replace(/\./g, "").replace(",", ".");
  else digits = digits.replace(/,/g, "");
  return /^\d+(\.\d+)?$/.test(digits) ? { value: Number(digits), decimals: (digits.split(".")[1] || "").replace(/0+$/, "").length, negative, mark } : null;
}

/** The columns an expense can be filled from, with the headings they usually have. */
export const FIELDS = [
  { key: "date", label: "Date", required: true, match: /date|දිනය|திகதி/i },
  { key: "title", label: "Title", required: true, match: /title|description|details|particular|narration|merchant|payee|^name$/i },
  { key: "amount", label: "Amount", required: true, match: /^(?!.*date).*(amount|debit|withdraw|paid out|money out|^payments?$|spent|cost|price|value)/i },
  { key: "category", label: "Category", match: /category|^type$/i },
  { key: "paymentMethod", label: "Paid with", match: /paid with|payment|method/i },
  { key: "note", label: "Note", match: /note|memo|remark|comment/i },
  { key: "tags", label: "Tags", match: /^tags?$|label/i },
];

function guessDateFormat(values) {
  const numbers = values.map((v) => v.split(/[\s/.,-]+/));
  if (numbers.some((p) => /^\d{4}$/.test(p[0]))) return "YMD";
  if (numbers.some((p) => Number(p[0]) <= 12 && Number(p[1]) > 12)) return "MDY";
  return "DMY";
}

/**
 * Finds the heading row (bank statements often start with account details), and guesses which column is
 * which, the date format, and whether spending is written as negative amounts.
 */
export function guessSettings(rows) {
  const isHeading = (row) => !row.some((c) => parseAmount(c)) && row.filter((c) => FIELDS.some((f) => f.match.test(c))).length >= 2;
  const heading = rows.slice(0, 30).findIndex(isHeading);
  const body = rows.slice(heading + 1);
  const width = Math.max(...rows.map((r) => r.length));
  const names = Array.from({ length: width }, (_, i) => (heading >= 0 && rows[heading][i]) || `Column ${i + 1}`);

  const columns = {};
  const free = new Set(names.keys());
  FIELDS.forEach(({ key, match }) => {
    const found = heading >= 0 ? [...free].find((i) => match.test(names[i])) : undefined;
    columns[key] = found === undefined ? "" : found;
    if (found !== undefined) free.delete(found);
  });
  const dateFormat = guessDateFormat(columns.date === "" ? [] : body.map((r) => r[columns.date] || ""));
  return { heading, names, columns, dateFormat, negative: guessNegative(body, columns.amount) };
}

export function guessNegative(body, column) {
  if (column === "") return false;
  const amounts = body.map((r) => parseAmount(r[column] || "")).filter((a) => a && a.value > 0);
  return amounts.filter((a) => a.negative).length > amounts.length / 2;
}

/** Our own export puts ' before text that a spreadsheet would run as a formula. */
const plain = (text) => String(text || "").replace(/^'(?=[=+\-@\t\r])/, "").trim();

const sameText = (list, text) => list.find((item) => item.toLowerCase() === text.toLowerCase());
const dayAndAmount = (date, amount) => `${String(date).slice(0, 10)} ${Number(amount).toFixed(2)}`;

/**
 * Turns the rows into expenses. Each result has a status: "ok", "duplicate" (same day and amount as an
 * expense that is already saved), "skipped" (not spending) or "problem", and a message for the last three.
 */
export function buildRows(body, { columns, dateFormat, negative }, suggestions, existing) {
  const usual = new Map(suggestions.map((s) => [s.title.toLowerCase(), s.category]));
  const saved = new Map();
  existing.forEach((e) => {
    const key = dayAndAmount(e.date, e.amount);
    saved.set(key, (saved.get(key) || 0) + 1);
  });

  return body.map((cells, index) => {
    const cell = (key) => (columns[key] === "" ? "" : plain(cells[columns[key]]));
    const date = parseDate(cell("date"), dateFormat);
    const amount = parseAmount(cell("amount"));
    const title = cell("title").replace(/\s+/g, " ").slice(0, 100).trim();
    const row = {
      index,
      title,
      date,
      amount: amount?.value ?? null,
      category: sameText(CATEGORY_NAMES, cell("category")) || sameText(CATEGORY_NAMES, usual.get(title.toLowerCase()) || "") || "Other",
      paymentMethod: sameText(PAYMENT_METHODS, cell("paymentMethod")) || null,
      note: cell("note").slice(0, 500) || null,
      tags: [...new Set(cell("tags").split(",").map((t) => t.trim().replace(/^#+/, "").trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 10),
    };
    const as = (status, message) => ({ ...row, status, message });

    if (!cell("amount") || amount?.value === 0) return as("skipped", "No amount");
    if (!amount) return as("problem", `"${cell("amount")}" is not an amount`);
    if (amount.mark ? amount.mark === "CR" : amount.negative !== negative) return as("skipped", "Money in");
    if (amount.decimals > 2) return as("problem", "More than 2 decimal places");
    if (amount.value >= 1e10) return as("problem", "Amount is too large");
    if (!date) return as("problem", cell("date") ? `"${cell("date")}" is not a date` : "No date");
    if (!title) return as("problem", "No title");

    // Each saved expense explains one row, so a second coffee on the same day is not a duplicate.
    const key = dayAndAmount(date, amount.value);
    if (saved.get(key) > 0) {
      saved.set(key, saved.get(key) - 1);
      return as("duplicate", "Looks like one you already have");
    }
    return as("ok", "");
  });
}
