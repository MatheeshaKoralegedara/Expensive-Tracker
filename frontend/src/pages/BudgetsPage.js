import React, { useEffect, useState } from "react";
import api from "../api";
import { useQuickAdd } from "../components/QuickAdd";
import { useToast } from "../components/Toast";
import BudgetMeter from "../components/BudgetMeter";
import { CATEGORIES } from "../lib/categories";
import { budgetTone, fetchSummary, leftOrOver, usedPercent } from "../lib/budgets";
import { errorMessage, formatCurrency, formatMonth, monthOf, todayIso } from "../lib/format";

const OVERALL = "overall";
const ROWS = [{ key: OVERALL, name: "All spending" }, ...CATEGORIES.map((c) => ({ key: c.name, ...c }))];

const clean = (text) => text.replace(/[,\s]/g, "");

function toValues(summary) {
  const limits = { [OVERALL]: summary.limit };
  summary.categories.forEach((c) => { limits[c.name] = c.limit; });
  return Object.fromEntries(ROWS.map(({ key }) => [key, limits[key] ? String(Number(limits[key])) : ""]));
}

function validate(values) {
  const errors = {};
  Object.entries(values).forEach(([key, text]) => {
    if (clean(text) && !/^\d{1,10}(\.\d{1,2})?$/.test(clean(text))) errors[key] = "Enter an amount like 15000 or 15000.50";
  });
  return errors;
}

function BudgetRow({ row, spent, limit, value, error, onChange }) {
  const id = `limit-${row.key}`;
  const percent = usedPercent(spent, limit);
  return (
    <div className="budget-row">
      <div className="budget-progress">
        <div className="share-head">
          <span className="label">
            {row.color && <span className="dot" style={{ background: row.color }} />}{row.name}
          </span>
          <span className="value"><strong>{formatCurrency(spent)}</strong> spent</span>
        </div>
        {limit ? (
          <>
            <BudgetMeter spent={spent} limit={limit} label={`${row.name} limit used`} />
            <p className={`stat-helper ${budgetTone(percent)}`} style={{ marginTop: 6 }}>
              {leftOrOver(spent, limit)} · {Math.floor(percent)}% used
            </p>
          </>
        ) : <p className="stat-helper">No limit</p>}
      </div>
      <div className="field budget-limit">
        <label className="field-label" htmlFor={id}>Monthly limit (Rs.)<span className="sr-only"> for {row.name}</span></label>
        <input
          id={id}
          className={`input-field${error ? " invalid" : ""}`}
          inputMode="decimal"
          autoComplete="off"
          placeholder="No limit"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {error && <span id={`${id}-error`} className="field-error">{error}</span>}
      </div>
    </div>
  );
}

function BudgetsPage() {
  const [summary, setSummary] = useState(null);
  const [values, setValues] = useState(null);
  const [errors, setErrors] = useState({});
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reloads, setReloads] = useState(0);
  const { savedCount } = useQuickAdd();
  const toast = useToast();
  const month = monthOf(todayIso());

  useEffect(() => {
    let stale = false;
    fetchSummary(month)
      .then((data) => {
        if (stale) return;
        setSummary(data);
        // Later reloads refresh the spending but keep whatever is being typed.
        setValues((current) => current || toValues(data));
        setLoadError("");
      })
      .catch((err) => { if (!stale) setLoadError(errorMessage(err, "Couldn't load your budgets.")); });
    return () => { stale = true; };
  }, [month, reloads, savedCount]);

  if (loadError) {
    return (
      <div className="card empty-state" role="alert">
        <strong>{loadError}</strong>
        <button className="btn-secondary" onClick={() => setReloads((n) => n + 1)} style={{ marginTop: 12 }}>Try again</button>
      </div>
    );
  }
  if (!summary) return <div className="skeleton" style={{ height: 480 }} />;

  const save = (event) => {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    const amount = (key) => (clean(values[key]) ? Number(clean(values[key])) : null);
    setSaving(true);
    api.put("/budgets", {
      overall: amount(OVERALL),
      categories: Object.fromEntries(CATEGORIES.map(({ name }) => [name, amount(name)])),
    })
      .then(() => {
        toast.success("Budgets saved");
        setReloads((n) => n + 1);
      })
      .catch((err) => toast.error(errorMessage(err, "Couldn't save your budgets.")))
      .finally(() => setSaving(false));
  };

  const byName = Object.fromEntries(summary.categories.map((c) => [c.name, c]));
  const overall = Number(clean(values[OVERALL])) || 0;
  const sum = CATEGORIES.reduce((total, { name }) => total + (Number(clean(values[name])) || 0), 0);

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="page-header">
        <div>
          <h1>Budgets</h1>
          <p className="page-sub">Spending in {formatMonth(month)}. Limits repeat every month until you change them.</p>
        </div>
      </div>

      <form className="card" onSubmit={save} noValidate aria-label="Monthly limits">
        {ROWS.map((row) => (
          <BudgetRow
            key={row.key}
            row={row}
            spent={row.key === OVERALL ? summary.total : byName[row.key]?.spent || 0}
            limit={row.key === OVERALL ? summary.limit : byName[row.key]?.limit}
            value={values[row.key]}
            error={errors[row.key]}
            onChange={(text) => {
              setValues((v) => ({ ...v, [row.key]: text }));
              setErrors((e) => ({ ...e, [row.key]: undefined }));
            }}
          />
        ))}
        <div className="budget-save">
          <p className="stat-helper">
            {overall > 0 && sum > overall
              ? `Your category limits add up to ${formatCurrency(sum)}, which is more than your limit for all spending.`
              : "Leave a limit empty to turn it off."}
          </p>
          <button className="btn-primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save budgets"}</button>
        </div>
      </form>
    </div>
  );
}

export default BudgetsPage;
