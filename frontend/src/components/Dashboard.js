import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bar } from "react-chartjs-2";
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale, Tooltip } from "chart.js";
import api from "../api";
import Icon from "./Icon";
import { categoryColor } from "../lib/categories";
import { errorMessage, formatCurrency, formatCurrencyShort, formatDay, formatWeekday, greeting } from "../lib/format";
import { currentUser } from "./Sidebar";
import { useQuickAdd } from "./QuickAdd";

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

const CHART_TEXT = "#9A9DAB";
const CHART_GRID = "rgba(255,255,255,0.06)";

function StatCard({ label, value, helper, tone }) {
  return (
    <div className="card">
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      {helper && <p className={`stat-helper${tone ? ` ${tone}` : ""}`}>{helper}</p>}
    </div>
  );
}

function budgetTone(percent) {
  if (percent >= 100) return "bad";
  if (percent >= 80) return "warn";
  return "good";
}

function TrendChart({ trend }) {
  const days = Object.keys(trend);
  const values = Object.values(trend).map(Number);

  const data = {
    labels: days.map(formatWeekday),
    datasets: [{
      label: "Spent",
      data: values,
      backgroundColor: "#8B7CFF",
      hoverBackgroundColor: "#A99BFF",
      borderRadius: { topLeft: 4, topRight: 4 },
      borderSkipped: "bottom",
      maxBarThickness: 36,
    }],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#1E2028",
        borderColor: "#34364A",
        borderWidth: 1,
        titleColor: "#E6E7EC",
        bodyColor: "#B4B7C4",
        padding: 10,
        displayColors: false,
        callbacks: {
          title: (items) => formatDay(days[items[0].dataIndex]),
          label: (item) => formatCurrency(item.raw),
        },
      },
    },
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: { color: CHART_TEXT, font: { family: "Inter" } } },
      y: {
        beginAtZero: true,
        grid: { color: CHART_GRID },
        border: { display: false },
        ticks: { color: CHART_TEXT, font: { family: "Inter" }, maxTicksLimit: 5, callback: (v) => formatCurrencyShort(v) },
      },
    },
  };

  return (
    <>
      <div style={{ height: 280 }}>
        <Bar data={data} options={options} aria-label="Spending per day over the last 7 days" role="img" />
      </div>
      <table className="sr-only">
        <caption>Spending per day, last 7 days</caption>
        <thead><tr><th scope="col">Day</th><th scope="col">Spent</th></tr></thead>
        <tbody>
          {days.map((day, i) => (
            <tr key={day}><th scope="row">{formatDay(day)}</th><td>{formatCurrency(values[i])}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function CategoryShare({ categories, total }) {
  return (
    <div className="share-list">
      {categories.map(([name, amount]) => {
        const share = total > 0 ? (amount / total) * 100 : 0;
        return (
          <div key={name}>
            <div className="share-head">
              <span className="label"><span className="dot" style={{ background: categoryColor(name) }} />{name}</span>
              <span className="value"><strong>{formatCurrency(amount)}</strong> · {Math.round(share)}%</span>
            </div>
            <div className="meter" aria-hidden="true">
              <div style={{ width: `${share}%`, background: categoryColor(name) }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Dashboard() {
  const [state, setState] = useState({ loading: true, error: "" });
  const [data, setData] = useState(null);
  const { open: openQuickAdd, savedCount } = useQuickAdd();

  const fetchAll = useCallback(() => {
    setState({ loading: true, error: "" });
    Promise.all([
      api.get("/expenses/total"),
      api.get("/expenses/weekly-summary"),
      api.get("/expenses/category-summary"),
      api.get("/expenses/weekly-trend"),
      api.get("/expenses/search", { params: { size: 5 } }),
      api.get("/users/me"),
    ])
      .then(([total, weekly, categories, trend, recent, profile]) => {
        setData({
          total: Number(total.data || 0),
          weekly: Number(weekly.data || 0),
          categories: categories.data || {},
          trend: trend.data || {},
          recent: recent.data?.items || [],
          count: recent.data?.totalItems || 0,
          profile: profile.data || {},
        });
        setState({ loading: false, error: "" });
      })
      .catch((err) => setState({ loading: false, error: errorMessage(err, "Couldn't load your dashboard.") }));
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll, savedCount]);

  const view = useMemo(() => {
    if (!data) return null;
    const categories = Object.entries(data.categories)
      .map(([name, amount]) => [name, Number(amount)])
      .sort((a, b) => b[1] - a[1]);
    const budget = Number(data.profile.weeklyBudget || 0);
    const budgetUsed = budget > 0 ? (data.weekly / budget) * 100 : 0;
    const average = data.count ? data.total / data.count : 0;
    return { categories, budget, budgetUsed, average, top: categories[0] };
  }, [data]);

  const user = currentUser();
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="page-header">
        <div>
          <p className="page-sub" style={{ margin: "0 0 4px" }}>{today}</p>
          <h1>{greeting()}, {user.displayName}</h1>
        </div>
        <button className="btn-primary hide-mobile" onClick={openQuickAdd}><Icon name="plus" strokeWidth={2.5} />Add expense</button>
      </div>

      {state.loading && !data && (
        <>
          <div className="grid grid-stats">{[1, 2, 3, 4].map((i) => <div key={i} className="skeleton" style={{ height: 124 }} />)}</div>
          <div className="grid grid-2">{[1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 300 }} />)}</div>
        </>
      )}

      {!state.loading && state.error && (
        <div className="card empty-state" role="alert">
          <strong>{state.error}</strong>
          <button className="btn-secondary" onClick={fetchAll} style={{ marginTop: 12 }}>Try again</button>
        </div>
      )}

      {view && !state.error && (
        <>
          <div className="grid grid-stats">
            <StatCard label="Total spent" value={formatCurrency(data.total)}
              helper={`${data.count} expense${data.count === 1 ? "" : "s"} tracked`} />
            <StatCard label="Last 7 days" value={formatCurrency(data.weekly)}
              helper={view.budget > 0 ? `${Math.round(view.budgetUsed)}% of weekly budget` : "No weekly budget set"}
              tone={view.budget > 0 ? budgetTone(view.budgetUsed) : undefined} />
            <StatCard label="Average expense" value={formatCurrency(view.average)} helper="Across all expenses" />
            <StatCard label="Top category" value={view.top ? view.top[0] : "—"}
              helper={view.top ? `${formatCurrency(view.top[1])} · ${Math.round((view.top[1] / (data.total || 1)) * 100)}% of spend` : "Add an expense to see this"} />
          </div>

          <section className="card" aria-labelledby="budget-title">
            {view.budget > 0 ? (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px 32px" }}>
                <div style={{ flex: "1 1 240px" }}>
                  <h2 id="budget-title" className="stat-label" style={{ fontFamily: "var(--font-body)", fontWeight: 400 }}>Weekly budget</h2>
                  <p className="stat-value" style={{ margin: "8px 0 4px" }}>
                    {view.budgetUsed >= 100
                      ? `${formatCurrency(data.weekly - view.budget)} over`
                      : `${formatCurrency(view.budget - data.weekly)} left`}
                  </p>
                  <p className="stat-helper">{formatCurrency(data.weekly)} of {formatCurrency(view.budget)} spent in the last 7 days</p>
                </div>
                <div style={{ flex: "2 1 280px" }}>
                  <div className={`meter ${budgetTone(view.budgetUsed) === "good" ? "" : budgetTone(view.budgetUsed)}`}
                    role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(Math.round(view.budgetUsed), 100)}
                    aria-label="Weekly budget used" style={{ height: 10 }}>
                    <div style={{ width: `${Math.min(view.budgetUsed, 100)}%` }} />
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <h2 id="budget-title" className="card-title">Set a weekly budget</h2>
                  <p className="stat-helper" style={{ marginTop: 4 }}>See how much you have left each week.</p>
                </div>
                <Link to="/settings" className="btn-secondary">Set budget</Link>
              </div>
            )}
          </section>

          <div className="grid grid-2">
            <section className="card" aria-labelledby="trend-title">
              <div className="card-head"><h2 id="trend-title" className="card-title">Last 7 days</h2></div>
              {Object.values(data.trend).some((v) => Number(v) > 0)
                ? <TrendChart trend={data.trend} />
                : <p className="empty-state"><strong>No spending this week</strong>Expenses from the last 7 days show up here.</p>}
            </section>

            <section className="card" aria-labelledby="cat-title">
              <div className="card-head"><h2 id="cat-title" className="card-title">Where it goes</h2></div>
              {view.categories.length
                ? <CategoryShare categories={view.categories} total={data.total} />
                : <p className="empty-state"><strong>No categories yet</strong>Your spending by category shows up here.</p>}
            </section>
          </div>

          <section className="card" aria-labelledby="recent-title">
            <div className="card-head">
              <h2 id="recent-title" className="card-title">Recent expenses</h2>
              <Link to="/expenses" className="link-btn">View all</Link>
            </div>
            {data.recent.length === 0 ? (
              <div className="empty-state">
                <strong>Nothing here yet</strong>
                Add your first expense to start tracking.
                <div style={{ marginTop: 14 }}><button className="btn-primary" onClick={openQuickAdd}>Add expense</button></div>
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
        </>
      )}
    </div>
  );
}

export default Dashboard;
