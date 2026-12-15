import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import GoalMeter from "./GoalMeter";
import { goalProgress } from "../lib/goals";
import { formatCurrency } from "../lib/format";

const SHOWN = 3;

/** Dashboard card; on phones it is also the way to the Goals page. Hidden if the goals don't load. */
function GoalsCard() {
  const [goals, setGoals] = useState(null);

  useEffect(() => {
    let stale = false;
    api.get("/goals").then((res) => { if (!stale) setGoals(res.data); }).catch(() => {});
    return () => { stale = true; };
  }, []);

  if (!goals) return null;
  // Goals that still need money come first.
  const sorted = [...goals].sort((a, b) => goalProgress(a).reached - goalProgress(b).reached);

  return (
    <section className="card" aria-labelledby="goals-title">
      <div className="card-head">
        <h2 id="goals-title" className="card-title">Savings goals</h2>
        <Link to="/goals" className="link-btn">{goals.length ? `See all${goals.length > SHOWN ? ` (${goals.length})` : ""}` : "Set a goal"}</Link>
      </div>
      {goals.length === 0 ? (
        <p className="stat-helper">Saving for something? Set a target and follow your progress here.</p>
      ) : (
        <div className="goal-lines">
          {sorted.slice(0, SHOWN).map((goal) => (
            <div key={goal.id}>
              <div className="share-head">
                <span className="label">{goal.name}</span>
                <span className="value"><strong>{formatCurrency(goal.saved)}</strong> · {goalProgress(goal).percent}%</span>
              </div>
              <GoalMeter goal={goal} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default GoalsCard;
