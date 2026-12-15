import React from "react";
import { goalProgress } from "../lib/goals";

function GoalMeter({ goal }) {
  const { percent, reached } = goalProgress(goal);
  return (
    <div className={`meter${reached ? " reached" : ""}`} role="progressbar" aria-label={`${goal.name} saved`}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <div style={{ width: `${percent}%` }} />
    </div>
  );
}

export default GoalMeter;
