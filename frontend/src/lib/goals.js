import { daysBetween, formatCurrency, formatDay, todayIso } from "./format";

const DAYS_PER_MONTH = 365.25 / 12;

/** Progress of a goal, and the advice that goes with its target date. */
export function goalProgress(goal, today = todayIso()) {
  const target = Number(goal.target);
  const saved = Number(goal.saved);
  const left = Math.max(target - saved, 0);
  const progress = { percent: Math.min(Math.floor((saved / target) * 100), 100), left, reached: left === 0 };
  if (progress.reached) return { ...progress, tone: "good", text: "Goal reached" };
  if (!goal.targetDate) return { ...progress, tone: "", text: `${formatCurrency(left)} to go` };

  const daysLeft = daysBetween(today, goal.targetDate);
  if (daysLeft < 0) return { ...progress, tone: "warn", text: `The date has passed with ${formatCurrency(left)} to go` };
  // In the last month, everything that is left has to come now.
  const perMonth = Math.ceil(left / Math.max(daysLeft / DAYS_PER_MONTH, 1));

  // Behind means more than one month's share short of an even pace.
  const total = daysBetween(goal.createdOn, goal.targetDate);
  const pace = target / Math.max(total, 1);
  const behind = pace * daysBetween(goal.createdOn, today) - saved > pace * DAYS_PER_MONTH;
  return {
    ...progress,
    tone: behind ? "warn" : "",
    text: `${behind ? "Behind: save" : "Save"} ${formatCurrency(perMonth)} a month to finish by ${formatDay(goal.targetDate)}`,
  };
}
