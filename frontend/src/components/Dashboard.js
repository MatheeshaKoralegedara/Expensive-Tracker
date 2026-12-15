import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Icon from "./Icon";
import BudgetMeter from "./BudgetMeter";
import DailyChart from "./DailyChart";
import GoalsCard from "./GoalsCard";
import Insights from "./Insights";
import UpcomingBills from "./UpcomingBills";
import { budgetTone, fetchSummary, leftOrOver, usedPercent } from "../lib/budgets";
import { categoryColor } from "../lib/categories";
import { fetchRecurring } from "../lib/recurring";
import {
  errorMessage, formatCurrency, formatDay, formatMonth, formatRange, greeting, monthOf, monthRange, shiftMonth, todayIso,
} from "../lib/format";
import { currentUser } from "./Sidebar";
import { useQuickAdd } from "./QuickAdd";

function StatCard({ label, value, helper, tone }) {
  return (
    <div className="card">
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      {helper && <p className={`stat-helper${tone ? ` ${tone}` : ""}`}>{helper}</p>}
    </div>
  );
}

function MonthSwitcher({ month, current, onChange }) {
  return (
    <div className="month-switcher" role="group" aria-label="Month">
      <button className="btn-ghost btn-icon" onClick={() => onChange(shiftMonth(month, -1))} aria-label="Previous month">
        <Icon name="left" />
      </button>
      <strong aria-live="polite">{formatMonth(month)}</strong>
      <button className="btn-ghost btn-icon" onClick={() => onChange(shiftMonth(month, 1))} disabled={month >= current} aria-label="Next month">
        <Icon name="right" />
      </button>
      {month !== current && <button className="btn-ghost btn-sm" onClick={() => onChange(current)}>This month</button>}
    </div>
  );
}

/** Each row opens the month's expenses in that category. */
function CategoryShare({ categories, total, month }) {
  const { from, to } = monthRange(month);
  return (
    <div className="share-list">
      {categories.map(({ name, spent }) => {
        const share = Number(total) > 0 ? (Number(spent) / Number(total)) * 100 : 0;
        return (
          <Link key={name} className="share-link" to={`/expenses?${new URLSearchParams({ category: name, from, to })}`}>
            <div className="share-head">
              <span className="label"><span className="dot" style={{ background: categoryColor(name) }} />{name}</span>
              <span className="value"><strong>{formatCurrency(spent)}</strong> · {Math.round(share)}%</span>
            </div>
            <div className="meter" aria-hidden="true">
              <div style={{ width: `${share}%`, background: categoryColor(name) }} />
            </div>
          </Link>
        );
      })}
    </div>
  );
}

function BudgetLine({ title, spent, limit, note }) {
  return (
    <div className="budget-line">
      <p className="stat-label">{title}</p>
      <p className="stat-value">{leftOrOver(spent, limit)}</p>
      <BudgetMeter spent={spent} limit={limit} label={`${title} used`} />
      <p className="stat-helper" style={{ marginTop: 8 }}>{formatCurrency(spent)} of {formatCurrency(limit)}{note}</p>
    </div>
  );
}

/** Bills waiting or due soon; on phones this card is also the way to the Recurring page. */
function BillsCard({ recurring, onChanged }) {
  const none = recurring.items.length === 0;
  return (
    <section className="card" aria-labelledby="bills-title">
      <div className="card-head" style={{ marginBottom: 6 }}>
        <h2 id="bills-title" className="card-title">Upcoming bills</h2>
        <Link to="/recurring" className="link-btn">{none ? "Set up" : "Manage"}</Link>
      </div>
      {recurring.upcoming.length > 0
        ? <UpcomingBills bills={recurring.upcoming} onChanged={onChanged} />
        : <p className="stat-helper">{none ? "Set up rent, bills and subscriptions once, and see here what's due." : "Nothing is due in the next 14 days."}</p>}
    </section>
  );
}

function BudgetCard({ data, isCurrent, billsDue }) {
  const limited = data.categories.filter((c) => c.limit);
  const close = limited
    .map((c) => ({ ...c, percent: usedPercent(c.spent, c.limit) }))
    .filter((c) => budgetTone(c.percent) !== "good")
    .sort((a, b) => b.percent - a.percent);

  if (!data.limit && !limited.length && !data.week) {
    return (
      <section className="card budget-empty" aria-labelledby="budget-title">
        <div>
          <h2 id="budget-title" className="card-title">Set a monthly budget</h2>
          <p className="stat-helper" style={{ marginTop: 4 }}>Choose a limit for all spending or for single categories, and see what's left.</p>
        </div>
        <Link to="/budgets" className="btn-secondary">Set budget</Link>
      </section>
    );
  }

  return (
    <section className="card" aria-labelledby="budget-title">
      <div className="card-head">
        <div>
          <h2 id="budget-title" className="card-title">Budgets</h2>
          {!isCurrent && <p className="stat-helper" style={{ marginTop: 4 }}>Compared with your current limits</p>}
        </div>
        <Link to="/budgets" className="link-btn">Manage</Link>
      </div>
      <div className="budget-body">
        {(data.limit || data.week) && (
          <div className="budget-lines">
            {data.limit && <BudgetLine title="Monthly budget" spent={data.total} limit={data.limit}
              note={billsDue > 0 ? ` · ${leftOrOver(Number(data.total) + billsDue, data.limit)} after ${formatCurrency(billsDue)} of bills still due` : ""} />}
            {data.week && <BudgetLine title="Weekly budget" spent={data.week.spent} limit={data.week.limit} note=" in the last 7 days" />}
          </div>
        )}
        {close.length > 0 && (
          <ul className="budget-alerts">
            {close.map((c) => (
              <li key={c.name} className={`alert alert-${budgetTone(c.percent)}`}>
                <Icon name="alert" />
                <span><strong>{c.name}</strong> {leftOrOver(c.spent, c.limit)}</span>
                <span>{Math.floor(c.percent)}% used</span>
              </li>
            ))}
          </ul>
        )}
        {limited.length > 0 && !close.length && (
          <p className="stat-helper good budget-ok"><Icon name="check" size={16} />Every category limit is less than 80% used</p>
        )}
      </div>
    </section>
  );
}

function comparisonCard({ current, previous, previousFrom, previousTo }) {
  const range = formatRange(previousFrom, previousTo);
  const before = Number(previous);
  const difference = Number(current) - before;
  if (before === 0) return { value: "—", helper: `Nothing recorded for ${range}` };
  if (Math.abs(difference) < 0.005) return { value: "Same", helper: `as ${range}` };
  const word = difference > 0 ? "more" : "less";
  return {
    value: formatCurrency(Math.abs(difference)),
    helper: `${word} than ${range} (${Math.round((Math.abs(difference) / before) * 100)}%)`,
    tone: difference > 0 ? "warn" : "good",
  };
}

function Dashboard() {
  const [params, setParams] = useSearchParams();
  const [state, setState] = useState({ loading: true, error: "" });
  const [data, setData] = useState(null);
  const [recurring, setRecurring] = useState(null);
  const [reloads, setReloads] = useState(0);
  const { open: openQuickAdd, savedCount, refresh } = useQuickAdd();

  // The month is in the address, so Back returns to the month that was open.
  const current = monthOf(todayIso());
  const asked = params.get("month") || "";
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(asked) && asked < current ? asked : current;

  useEffect(() => {
    // `stale` drops the answer for a month that is no longer shown.
    let stale = false;
    setState({ loading: true, error: "" });
    fetchSummary(month)
      .then((summary) => {
        if (stale) return;
        setData(summary);
        setState({ loading: false, error: "" });
      })
      .catch((err) => { if (!stale) setState({ loading: false, error: errorMessage(err, "Couldn't load your dashboard.") }); });
    return () => { stale = true; };
  }, [month, reloads, savedCount]);

  useEffect(() => {
    let stale = false;
    // The rest of the dashboard works without the bills, so a failure only hides their card.
    fetchRecurring().then((overview) => { if (!stale) setRecurring(overview); }).catch(() => { if (!stale) setRecurring(null); });
    return () => { stale = true; };
  }, [reloads, savedCount]);

  const user = currentUser();
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  // Labels follow the loaded month: while another one loads, the old figures stay visible.
  const isCurrent = data?.month === current;
  const spentOn = data ? data.categories.filter((c) => Number(c.spent) > 0) : [];
  const top = spentOn[0];

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="page-header">
        <div>
          <p className="page-sub" style={{ margin: "0 0 4px" }}>{today}</p>
          <h1>{greeting()}, {user.displayName}</h1>
        </div>
        <button className="btn-primary hide-mobile" onClick={openQuickAdd}><Icon name="plus" strokeWidth={2.5} />Add expense</button>
      </div>

      <MonthSwitcher month={month} current={current} onChange={(m) => setParams(m === current ? {} : { month: m })} />

      {state.loading && !data && (
        <>
          <div className="grid grid-stats">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 124 }} />)}</div>
          <div className="grid grid-2">{[1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 300 }} />)}</div>
        </>
      )}

      {state.error && (
        <div className="card empty-state" role="alert">
          <strong>{state.error}</strong>
          <button className="btn-secondary" onClick={() => setReloads((n) => n + 1)} style={{ marginTop: 12 }}>Try again</button>
        </div>
      )}

      {data && !state.error && (
        <div className="month-view" aria-busy={state.loading} style={{ opacity: state.loading ? 0.6 : 1 }}>
          <div className="grid grid-stats">
            <StatCard label={isCurrent ? "Spent this month" : "Spent"} value={formatCurrency(data.total)}
              helper={`${data.count} expense${data.count === 1 ? "" : "s"}`} />
            <StatCard label={isCurrent ? "Compared with last month" : "Compared with the month before"} {...comparisonCard(data.comparison)} />
            <StatCard label="Average per day" value={formatCurrency(data.averagePerDay)}
              helper={isCurrent ? "So far this month" : "Over the whole month"} />
            <StatCard label="Top category" value={top ? top.name : "—"}
              helper={top ? `${formatCurrency(top.spent)} · ${Math.round((top.spent / data.total) * 100)}% of spending` : "No spending yet"} />
          </div>

          <BudgetCard data={data} isCurrent={isCurrent} billsDue={isCurrent && recurring ? Number(recurring.dueThisMonth) : 0} />

          <div className="grid grid-2 fill">
            {isCurrent && recurring && <BillsCard recurring={recurring} onChanged={refresh} />}
            <Insights month={data.month} isCurrent={isCurrent} reloadKey={savedCount} />
          </div>

          <div className="grid grid-2">
            <section className="card" aria-labelledby="trend-title">
              <div className="card-head"><h2 id="trend-title" className="card-title">Spending per day</h2></div>
              {Number(data.total) > 0
                ? <DailyChart daily={data.daily} month={data.month} />
                : <p className="empty-state"><strong>No spending in {formatMonth(data.month)}</strong>Expenses from this month show up here.</p>}
            </section>

            <section className="card" aria-labelledby="cat-title">
              <div className="card-head"><h2 id="cat-title" className="card-title">Where it goes</h2></div>
              {spentOn.length
                ? <CategoryShare categories={spentOn} total={data.total} month={data.month} />
                : <p className="empty-state"><strong>No categories yet</strong>Spending by category shows up here.</p>}
            </section>
          </div>

          {isCurrent && <GoalsCard />}

          <section className="card" aria-labelledby="recent-title">
            <div className="card-head">
              <h2 id="recent-title" className="card-title">{isCurrent ? "Recent expenses" : "Last expenses of the month"}</h2>
              <Link to={isCurrent ? "/expenses" : `/expenses?${new URLSearchParams(monthRange(data.month))}`} className="link-btn">View all</Link>
            </div>
            {data.recent.length === 0 ? (
              <div className="empty-state">
                <strong>Nothing in {formatMonth(data.month)}</strong>
                {isCurrent && (
                  <>
                    Add an expense to start tracking this month.
                    <div style={{ marginTop: 14 }}><button className="btn-primary" onClick={openQuickAdd}>Add expense</button></div>
                  </>
                )}
              </div>
            ) : (
              <div className="row-list">
                {data.recent.map((e) => (
                  <div className="row-item" key={e.id}>
                    <div className="cat-icon" style={{ background: categoryColor(e.category) }} aria-hidden="true">
                      {(e.title || "?").charAt(0).toUpperCase()}
                    </div>
                    <div className="main">
                      <div className="title">{e.title}</div>
                      <div className="meta">{e.category} · {formatDay(e.date)}</div>
                    </div>
                    <span className="amount">{formatCurrency(e.amount)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default Dashboard;
