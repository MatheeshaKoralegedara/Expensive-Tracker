import api from "../api";
import { formatCurrency, monthOf, todayIso } from "./format";

const WARN_AT = 80;

/** The month's totals, limits and recent expenses. `month` is "YYYY-MM". */
export function fetchSummary(month) {
  return api.get("/summary", { params: { month, today: todayIso() } }).then((res) => res.data);
}

export function usedPercent(spent, limit) {
  return Number(limit) > 0 ? (Number(spent) / Number(limit)) * 100 : 0;
}

/** "good", "warn" from 80%, "bad" from 100%. */
export function budgetTone(percent) {
  if (percent >= 100) return "bad";
  if (percent >= WARN_AT) return "warn";
  return "good";
}

/** "Rs. 500.00 left" or "Rs. 120.00 over" */
export function leftOrOver(spent, limit) {
  const left = Number(limit) - Number(spent);
  return left < 0 ? `${formatCurrency(-left)} over` : `${formatCurrency(left)} left`;
}

function crossing(name, spent, limit, added) {
  const after = usedPercent(spent, limit);
  const before = usedPercent(Number(spent) - added, limit);
  if (budgetTone(after) === budgetTone(before)) return null;
  if (after < 100) return `${name} is at ${Math.floor(after)}% of its monthly limit`;
  return Number(spent) > Number(limit)
    ? `${name} is ${formatCurrency(Number(spent) - Number(limit))} over its monthly limit`
    : `${name} has reached its monthly limit`;
}

/**
 * Warnings for limits that a newly added expense has just pushed past 80% or 100%.
 * Only for this month, and only on the way past, so it doesn't nag on every expense.
 */
export async function budgetWarnings({ amount, category, date }) {
  const month = monthOf(todayIso());
  if (monthOf(date) !== month) return [];
  const summary = await fetchSummary(month);
  const entry = summary.categories.find((c) => c.name === category);
  return [
    entry && crossing(category, entry.spent, entry.limit, amount),
    crossing("Your total spending", summary.total, summary.limit, amount),
  ].filter(Boolean);
}
