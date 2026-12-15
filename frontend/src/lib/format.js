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

/** Short weekday label for charts: "Mon". */
export function formatWeekday(iso) {
  return parseIso(iso).toLocaleDateString("en-GB", { weekday: "short" });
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
