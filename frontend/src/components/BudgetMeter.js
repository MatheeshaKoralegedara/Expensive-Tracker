import React from "react";
import { budgetTone, usedPercent } from "../lib/budgets";

/** Progress bar for a limit: yellow from 80%, red from 100%. */
function BudgetMeter({ spent, limit, label }) {
  const percent = usedPercent(spent, limit);
  const width = Math.min(percent, 100);
  return (
    <div className={`meter ${budgetTone(percent)}`} role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(width)} aria-valuetext={`${Math.floor(percent)}%`}>
      <div style={{ width: `${width}%` }} />
    </div>
  );
}

export default BudgetMeter;
