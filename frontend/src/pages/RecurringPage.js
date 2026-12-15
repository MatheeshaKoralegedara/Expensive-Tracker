import React, { useEffect, useState } from "react";
import api from "../api";
import ConfirmDialog from "../components/ConfirmDialog";
import Icon from "../components/Icon";
import RecurringForm from "../components/RecurringForm";
import UpcomingBills from "../components/UpcomingBills";
import { useQuickAdd } from "../components/QuickAdd";
import { useToast } from "../components/Toast";
import { categoryColor } from "../lib/categories";
import { errorMessage, formatCurrency, formatDay } from "../lib/format";
import { fetchRecurring, frequencyLabel, withToday } from "../lib/recurring";
import { useDialog } from "../lib/useDialog";

function FormDrawer({ item, onSaved, onClose }) {
  const ref = useDialog(onClose);
  // Clicking the backdrop does not close it: that would lose what has been typed.
  return (
    <>
      <div className="overlay" />
      <aside ref={ref} tabIndex={-1} className="drawer" role="dialog" aria-modal="true" aria-labelledby="recurring-form-title">
        <div className="card-head">
          <h2 id="recurring-form-title" className="card-title">{item ? `Edit ${item.title}` : "New recurring expense"}</h2>
          <button className="btn-ghost btn-icon" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <RecurringForm item={item} onSaved={onSaved} onCancel={onClose} />
      </aside>
    </>
  );
}

function stateText(item) {
  if (item.ended) return "Ended";
  if (item.paused) return "Paused";
  const end = item.endDate ? ` · Until ${formatDay(item.endDate)}` : "";
  return `Next: ${formatDay(item.nextDate)}${end} · ${item.autoAdd ? "Automatic" : "Asks you first"}`;
}

function RecurringPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState(null); // { item } while the drawer is open
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const { savedCount, refresh } = useQuickAdd();
  const toast = useToast();

  useEffect(() => {
    let stale = false;
    fetchRecurring()
      .then((overview) => { if (!stale) { setData(overview); setError(""); } })
      .catch((err) => { if (!stale) setError(errorMessage(err, "Couldn't load your recurring expenses.")); });
    return () => { stale = true; };
  }, [savedCount]);

  const run = (request, message) => {
    setBusy(true);
    request
      .then(() => { toast.success(message); setDeleting(null); refresh(); })
      .catch((err) => toast.error(errorMessage(err, "Couldn't save that change.")))
      .finally(() => setBusy(false));
  };
  const togglePaused = (item) => run(
    api.put(`/recurring/${item.id}/paused`, null, { params: { value: !item.paused, ...withToday().params } }),
    item.paused ? `${item.title} is active again` : `${item.title} is paused`
  );

  const addButton = (
    <button className="btn-primary" onClick={() => setForm({})}><Icon name="plus" strokeWidth={2.5} />Add recurring</button>
  );

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="page-header">
        <div>
          <h1>Recurring</h1>
          <p className="page-sub">Bills and subscriptions that come back.</p>
        </div>
        {data?.items.length > 0 && addButton}
      </div>

      {error && (
        <div className="card empty-state" role="alert">
          <strong>{error}</strong>
          <button className="btn-secondary" onClick={refresh} style={{ marginTop: 12 }}>Try again</button>
        </div>
      )}
      {!error && !data && <div className="skeleton" style={{ height: 320 }} />}

      {!error && data && data.items.length === 0 && (
        <div className="card empty-state">
          <strong>No recurring expenses yet</strong>
          Set up rent, a phone bill or a subscription once, and stop typing it every month.
          <div style={{ marginTop: 14 }}>{addButton}</div>
        </div>
      )}

      {!error && data && data.items.length > 0 && (
        <>
          {data.upcoming.length > 0 && (
            <section className="card" aria-labelledby="soon-title">
              <div className="card-head" style={{ marginBottom: 6 }}><h2 id="soon-title" className="card-title">Due now and in the next 14 days</h2></div>
              <UpcomingBills bills={data.upcoming} onChanged={refresh} />
            </section>
          )}

          <section className="card" aria-labelledby="all-title">
            <div className="card-head" style={{ marginBottom: 6 }}>
              <h2 id="all-title" className="card-title">All recurring expenses</h2>
              <span className="stat-helper">About <strong style={{ color: "var(--text)" }}>{formatCurrency(data.monthlyCost)}</strong> a month</span>
            </div>
            <div className="row-list">
              {data.items.map((item) => (
                <div key={item.id} className={`row-item bill-row${item.paused || item.ended ? " inactive" : ""}`}>
                  <span className="dot" style={{ background: categoryColor(item.category) }} />
                  <div className="main">
                    <div className="title">{item.title}</div>
                    <div className="meta">{frequencyLabel(item.frequency)} · {stateText(item)}</div>
                  </div>
                  <span className="amount">{formatCurrency(item.amount)}</span>
                  <div className="bill-actions">
                    <button className="btn-ghost btn-icon" onClick={() => setForm({ item })} aria-label={`Edit ${item.title}`}><Icon name="edit" /></button>
                    {!item.ended && (
                      <button className="btn-ghost btn-icon" onClick={() => togglePaused(item)} disabled={busy}
                        aria-label={`${item.paused ? "Resume" : "Pause"} ${item.title}`} title={item.paused ? "Resume" : "Pause"}>
                        <Icon name={item.paused ? "play" : "pause"} />
                      </button>
                    )}
                    <button className="btn-ghost btn-icon" onClick={() => setDeleting(item)} aria-label={`Delete ${item.title}`}><Icon name="trash" /></button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {form && <FormDrawer item={form.item} onClose={() => setForm(null)} onSaved={() => { setForm(null); refresh(); }} />}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.title}?`}
          message="It won't repeat any more. Expenses it has already added stay in your list."
          busy={busy}
          onConfirm={() => run(api.delete(`/recurring/${deleting.id}`), `${deleting.title} deleted`)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

export default RecurringPage;
