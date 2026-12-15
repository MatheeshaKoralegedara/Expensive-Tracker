import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import ExpenseList from "../components/ExpenseList";
import ExpenseForm from "../components/ExpenseForm";
import ConfirmDialog from "../components/ConfirmDialog";
import Icon from "../components/Icon";
import { useToast } from "../components/Toast";
import { CATEGORY_NAMES } from "../lib/categories";
import { errorMessage, formatCurrency } from "../lib/format";

const NO_FILTERS = { search: "", category: "", from: "", to: "" };

function EditDrawer({ expense, onSaved, onClose, onDelete }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="edit-title">
        <div className="card-head">
          <h2 id="edit-title" className="card-title">Edit expense</h2>
          <button className="btn-ghost btn-icon" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <ExpenseForm expense={expense} onSaved={onSaved} onCancel={onClose} />
        <button className="btn-danger btn-block" style={{ marginTop: 12 }} onClick={() => onDelete(expense)}>
          <Icon name="trash" />Delete expense
        </button>
      </aside>
    </>
  );
}

function ExpensesPage() {
  const [expenses, setExpenses] = useState([]);
  const [status, setStatus] = useState({ loading: true, error: "" });
  const [filters, setFilters] = useState(NO_FILTERS);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const toast = useToast();

  const load = useCallback(() => {
    setStatus({ loading: true, error: "" });
    api.get("/expenses")
      .then((res) => {
        setExpenses(res.data || []);
        setStatus({ loading: false, error: "" });
      })
      .catch((err) => setStatus({ loading: false, error: errorMessage(err, "Couldn't load your expenses.") }));
  }, []);

  useEffect(() => { load(); }, [load]);

  const setFilter = (field) => (event) => setFilters((f) => ({ ...f, [field]: event.target.value }));
  const hasFilters = Object.values(filters).some(Boolean);

  const visible = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return expenses
      .filter((e) => !q || String(e.title).toLowerCase().includes(q))
      .filter((e) => !filters.category || e.category === filters.category)
      .filter((e) => !filters.from || String(e.date) >= filters.from)
      .filter((e) => !filters.to || String(e.date) <= filters.to)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.id - a.id);
  }, [expenses, filters]);

  const visibleTotal = visible.reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const handleSaved = (saved) => {
    setExpenses((list) => list.map((e) => (e.id === saved.id ? saved : e)));
    setEditing(null);
  };

  const confirmDelete = () => {
    setDeleteBusy(true);
    api.delete(`/expenses/${deleting.id}`)
      .then(() => {
        setExpenses((list) => list.filter((e) => e.id !== deleting.id));
        toast.success("Expense deleted");
        setDeleting(null);
        setEditing(null);
      })
      .catch((err) => toast.error(errorMessage(err, "Couldn't delete the expense.")))
      .finally(() => setDeleteBusy(false));
  };

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="page-header">
        <div>
          <h1>Expenses</h1>
          <p className="page-sub">Search, filter and edit everything you've tracked.</p>
        </div>
        <Link to="/add" className="btn-primary hide-mobile"><Icon name="plus" strokeWidth={2.5} />Add expense</Link>
      </div>

      <section className="card" aria-label="Filters" style={{ padding: 16 }}>
        <div className="filters">
          <div className="field">
            <label className="field-label" htmlFor="f-search">Search</label>
            <div className="input-search">
              <Icon name="search" size={16} />
              <input id="f-search" className="input-field" placeholder="Search by title" value={filters.search} onChange={setFilter("search")} />
            </div>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="f-category">Category</label>
            <select id="f-category" className="input-field" value={filters.category} onChange={setFilter("category")}>
              <option value="">All categories</option>
              {CATEGORY_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="f-from">From</label>
            <input id="f-from" type="date" className="input-field" value={filters.from} max={filters.to || undefined} onChange={setFilter("from")} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="f-to">To</label>
            <input id="f-to" type="date" className="input-field" value={filters.to} min={filters.from || undefined} onChange={setFilter("to")} />
          </div>
          <button className="btn-ghost" onClick={() => setFilters(NO_FILTERS)} disabled={!hasFilters}>Clear</button>
        </div>
      </section>

      {status.loading && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton" style={{ height: 44 }} />)}
        </div>
      )}

      {!status.loading && status.error && (
        <div className="card empty-state" role="alert">
          <strong>{status.error}</strong>
          <button className="btn-secondary" onClick={load} style={{ marginTop: 12 }}>Try again</button>
        </div>
      )}

      {!status.loading && !status.error && (
        <>
          <div className="summary-bar" aria-live="polite">
            <span><strong>{visible.length}</strong> of {expenses.length} expense{expenses.length === 1 ? "" : "s"}</span>
            <span>Total shown: <strong>{formatCurrency(visibleTotal)}</strong></span>
          </div>
          <section className="card" style={{ padding: 0, overflow: "hidden" }}>
            {visible.length > 0 ? (
              <ExpenseList expenses={visible} onEdit={setEditing} onDelete={setDeleting} />
            ) : expenses.length === 0 ? (
              <div className="empty-state">
                <strong>No expenses yet</strong>
                Add your first one to get started.
                <div style={{ marginTop: 14 }}><Link to="/add" className="btn-primary">Add expense</Link></div>
              </div>
            ) : (
              <div className="empty-state">
                <strong>No expenses match these filters</strong>
                <button className="link-btn" onClick={() => setFilters(NO_FILTERS)}>Clear filters</button>
              </div>
            )}
          </section>
        </>
      )}

      {editing && (
        <EditDrawer expense={editing} onSaved={handleSaved} onClose={() => { if (!deleting) setEditing(null); }} onDelete={setDeleting} />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this expense?"
          message={`"${deleting.title}" (${formatCurrency(deleting.amount)}) will be removed. This can't be undone.`}
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

export default ExpensesPage;
