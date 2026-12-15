const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyShort = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** "Rs. 1,250.00" */
export function formatCurrency(value) {
  return `Rs. ${money.format(Number(value || 0))}`;
}

/** "Rs. 1,250" - for chart axes and tight spaces */
export function formatCurrencyShort(value) {
  return `Rs. ${moneyShort.format(Number(value || 0))}`;
}

/** Local date as "YYYY-MM-DD" (what the API and <input type="date"> use). */
export function toIsoDate(date) {
  const d = new Date(date);
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

export function todayIso() {
  return toIsoDate(new Date());
}

export function yesterdayIso() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toIsoDate(d);
}

/** Parse "YYYY-MM-DD" as a local date (new Date("2026-12-15") would be UTC). */
function parseIso(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** "Today", "Yesterday", or "12 Dec" (adds the year when it is not this year). */
export function formatDay(iso) {
  if (!iso) return "";
  const key = String(iso).slice(0, 10);
  if (key === todayIso()) return "Today";
  if (key === yesterdayIso()) return "Yesterday";
  const date = parseIso(key);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

export function daysBetween(from, to) {
  return Math.round((parseIso(to) - parseIso(from)) / 86400000);
}

/** Whole days from today: 0 today, 1 tomorrow, -1 yesterday. */
export function daysUntil(iso) {
  return daysBetween(todayIso(), iso);
}

/** Whether typed text is an amount above zero with at most 2 decimals. */
export function isMoney(text) {
  return /^\d{1,10}(\.\d{1,2})?$/.test(String(text).trim()) && Number(text) > 0;
}

/** "2026-12-15" -> "2026-12" */
export function monthOf(iso) {
  return String(iso).slice(0, 7);
}

export function shiftMonth(month, by) {
  const date = parseIso(month);
  date.setMonth(date.getMonth() + by);
  return monthOf(toIsoDate(date));
}

/** First and last day of a month, as ISO dates. */
export function monthRange(month) {
  const first = parseIso(month);
  return { from: toIsoDate(first), to: toIsoDate(new Date(first.getFullYear(), first.getMonth() + 1, 0)) };
}

/** "December 2026" */
export function formatMonth(month) {
  return parseIso(month).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

/** "1–15 Nov", or "1 Nov" for a single day. Both dates must be in the same month. */
export function formatRange(from, to) {
  const label = parseIso(to).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return from === to ? label : `${parseIso(from).getDate()}–${label}`;
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** Best message to show for a failed API call. */
export function errorMessage(error, fallback = "Something went wrong. Please try again.") {
  const data = error?.response?.data;
  if (data?.errors && typeof data.errors === "object") {
    const first = Object.values(data.errors)[0];
    if (first) return first;
  }
  if (data?.message) return data.message;
  if (error?.request && !error?.response) return "Can't reach the server. Check your connection.";
  return fallback;
}
