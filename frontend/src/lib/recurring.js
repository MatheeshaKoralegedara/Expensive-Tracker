import { useEffect, useRef } from "react";
import api from "../api";
import { daysUntil, formatDay, todayIso } from "./format";

export const FREQUENCIES = [
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "YEARLY", label: "Yearly" },
];

export function frequencyLabel(value) {
  return FREQUENCIES.find((f) => f.value === value)?.label || value;
}

/** The server needs the user's own date: it may be in another time zone. */
export const withToday = () => ({ params: { today: todayIso() } });

export function fetchRecurring() {
  return api.get("/recurring", withToday()).then((res) => res.data);
}

/** "Due today", "3 days overdue", "Due in 5 days" */
export function dueText(date) {
  const days = daysUntil(date);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days === -1) return "1 day overdue";
  return days < 0 ? `${-days} days overdue` : `Due in ${days} days (${formatDay(date)})`;
}

const RUN_KEY = "recurringRun";
const runKey = () => `${localStorage.getItem("username")} ${todayIso()}`;

/**
 * Adds the automatic expenses that have become due, once a day per tab: when the app opens, and
 * when someone returns to a tab that was left open overnight. `onAdded` gets how many were added.
 */
export function useDueExpenses(onAdded) {
  const onAddedRef = useRef(onAdded);
  onAddedRef.current = onAdded;

  useEffect(() => {
    let running = false;
    const run = () => {
      const key = runKey();
      if (running || document.hidden || sessionStorage.getItem(RUN_KEY) === key) return;
      running = true;
      api.post("/recurring/run", null, withToday())
        .then((res) => {
          sessionStorage.setItem(RUN_KEY, key);
          if (res.data.added > 0) onAddedRef.current(res.data.added);
        })
        .catch(() => {}) // Nothing is lost: the next page or visit tries again.
        .finally(() => { running = false; });
    };
    run();
    document.addEventListener("visibilitychange", run);
    return () => document.removeEventListener("visibilitychange", run);
  }, []);
}
