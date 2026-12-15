import React, { useEffect, useState } from "react";
import api from "../api";
import { formatCurrency, formatCurrencyShort, todayIso } from "../lib/format";
import Icon from "./Icon";

const percent = ({ amount, usual }) => Math.round((Math.abs(amount - usual) / usual) * 100);

/** [icon, tone, sentence] for each kind of fact the server sends. */
function describe(insight, isCurrent) {
  const { type, name, amount, usual } = insight;
  const than = isCurrent ? "than usual at this point in the month" : "than in your usual month";
  switch (type) {
    case "CATEGORY_UP":
      return ["up", "warn", <><strong>{name}</strong> is {percent(insight)}% higher {than}: {formatCurrencyShort(amount)} instead of {formatCurrencyShort(usual)}</>];
    case "CATEGORY_DOWN":
      return ["down", "good", <><strong>{name}</strong> is {percent(insight)}% lower {than}: {formatCurrencyShort(amount)} instead of {formatCurrencyShort(usual)}</>];
    case "EXPECTED_TOTAL":
      return ["calendar", "", <>You'll probably spend about <strong>{formatCurrencyShort(Math.round(amount / 100) * 100)}</strong> this month. Your usual month is {formatCurrencyShort(Math.round(usual / 100) * 100)}</>];
    case "BIGGEST":
      return ["wallet", "", <>Your biggest expense was <strong>{name}</strong>, {formatCurrency(amount)}</>];
    case "WEEKDAY":
      return ["calendar", "", <>You spend most on <strong>{name.charAt(0) + name.slice(1).toLowerCase()}s</strong>: about {formatCurrencyShort(amount)} each, without bills</>];
    default:
      return null;
  }
}

/** Short facts about the month. Shows nothing while loading, when there are none, or if they fail to load. */
function Insights({ month, isCurrent, reloadKey }) {
  const [insights, setInsights] = useState([]);

  useEffect(() => {
    let stale = false;
    api.get("/insights", { params: { month, today: todayIso() } })
      .then((res) => { if (!stale) setInsights(res.data || []); })
      .catch(() => { if (!stale) setInsights([]); });
    return () => { stale = true; };
  }, [month, reloadKey]);

  const facts = insights.map((insight) => [insight.type, describe(insight, isCurrent)]).filter(([, fact]) => fact);
  if (!facts.length) return null;

  return (
    <section className="card" aria-labelledby="insights-title">
      <div className="card-head"><h2 id="insights-title" className="card-title">Insights</h2></div>
      <ul className="insights">
        {facts.map(([type, [icon, tone, text]]) => (
          <li key={type}><span className={`insight-icon ${tone}`}><Icon name={icon} size={16} /></span><span>{text}</span></li>
        ))}
      </ul>
    </section>
  );
}

export default Insights;
