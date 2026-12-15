import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import api from "../api";
import ExpenseList from "../components/ExpenseList";
import ExpenseForm from "../components/ExpenseForm";
import ConfirmDialog from "../components/ConfirmDialog";
import Icon from "../components/Icon";
import { useQuickAdd } from "../components/QuickAdd";
import { useToast } from "../components/Toast";
import { CATEGORY_NAMES } from "../lib/categories";
import { PAYMENT_METHODS } from "../lib/payments";
import { errorMessage, formatCurrency, todayIso } from "../lib/format";
import { useDialog } from "../lib/useDialog";

const PAGE_SIZE = 20;
const TYPING_DELAY_MS = 300;
const NO_FILTERS = { q: "", category: "", paymentMethod: "", from: "", to: "", min: "", max: "" };
const NONE = new Set();

const SORT_OPTIONS = [
  ["date-desc", "Newest first"],
  ["date-asc", "Oldest first"],
  ["amount-desc", "Highest amount"],
  ["amount-asc", "Lowest amount"],
  ["title-asc", "Title A–Z"],
];

/** Other pages can link here with filters in the address: /expenses?category=Food&from=2026-12-01 */
function startFrom(search) {
  const asked = new URLSearchParams(search);
  const filters = Object.fromEntries(Object.keys(NO_FILTERS).map((key) => [key, asked.get(key) || ""]));
  return { filters, sort: { field: "date", dir: "desc" }, page: 0 };
}

function toFilterParams({ filters, sort }) {
  const set = Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
  return { ...set, sort: sort.field, dir: sort.dir };
}

function toParams(query) {
  return { ...toFilterParams(query), page: query.page, size: PAGE_SIZE };
}

function download(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function plural(count) {
  return `${count} expense${count === 1 ? "" : "s"}`;
}

function EditDrawer({ expense, onSaved, onClose, onDelete }) {
  const ref = useDialog(onClose);
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside ref={ref} tabIndex={-1} className="drawer" role="dialog" aria-modal="true" aria-labelledby="edit-title">
        <div className="card-head">
          <h2 id="edit-title" className="card-title">Edit expense</h2>
          <button className="btn-ghost btn-icon" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <ExpenseForm expense={expense} onSaved={onSaved} onCancel={onClose} />
        <button className="btn-danger btn-block" style={{ marginTop: 12 }} onClick={() => onDelete([expense])}>
          <Icon name="trash" />Delete expense
        </button>
      </aside>
    </>
  );
}

function BulkBar({ items, busy, onCategory, onTag, onDelete, onClear }) {
  const [tag, setTag] = useState("");
  const total = items.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  return (
    <div className="bulk-bar" role="region" aria-label="Actions for selected expenses">
      <div className="bulk-count">
        <strong>{items.length} selected</strong> <span>{formatCurrency(total)}</span>
      </div>
      <select className="input-field" aria-label="Change category" value="" disabled={busy} onChange={(e) => onCategory(e.target.value)}>
        <option value="" disabled>Change category…</option>
        {CATEGORY_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <form className="bulk-tag" onSubmit={(e) => { e.preventDefault(); if (tag.trim()) onTag(tag.trim()); }}>
        <input className="input-field" aria-label="Tag to add" placeholder="Tag" maxLength={30} value={tag} onChange={(e) => setTag(e.target.value)} />
        <button className="btn-secondary" type="submit" disabled={busy || !tag.trim()}>Add tag</button>
      </form>
      <button className="btn-danger" onClick={onDelete} disabled={busy}><Icon name="trash" />Delete</button>
      <button className="btn-ghost" onClick={onClear} disabled={busy}>Cancel</button>
    </div>
  );
}

function Expenses({ search }) {
  const [query, setQuery] = useState(() => startFrom(search));
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState({ loading: true, error: "" });
  const [reloads, setReloads] = useState(0);
  const [selected, setSelected] = useState(NONE);
  const [showFilters, setShowFilters] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const delay = useRef(0);
  const toast = useToast();
  const quickAdd = useQuickAdd();

  useEffect(() => {
    // `stale` drops answers to an older search that arrive after a newer one.
    let stale = false;
    const timer = setTimeout(() => {
      setStatus({ loading: true, error: "" });
      api.get("/expenses/search", { params: toParams(query) })
        .then((res) => {
          if (stale) return;
          if (res.data.items.length === 0 && res.data.totalPages > 0) {
            // The last page was emptied, for example by deleting everything on it.
            setQuery((q) => ({ ...q, page: res.data.totalPages - 1 }));
            return;
          }
          setResult(res.data);
          setSelected(NONE);
          setStatus({ loading: false, error: "" });
        })
        .catch((err) => {
          if (!stale) setStatus({ loading: false, error: errorMessage(err, "Couldn't load your expenses.") });
        });
    }, delay.current);
    delay.current = 0;
    return () => { stale = true; clearTimeout(timer); };
  }, [query, reloads, quickAdd.savedCount]);

  const { filters, sort, page } = query;
  const reload = () => setReloads((n) => n + 1);
  const setFilter = (field, typed = false) => (event) => {
    const { value } = event.target;
    delay.current = typed ? TYPING_DELAY_MS : 0;
    setQuery((q) => ({ ...q, page: 0, filters: { ...q.filters, [field]: value } }));
  };
  const clearFilters = () => setQuery((q) => ({ ...q, page: 0, filters: NO_FILTERS }));
  const setSort = (field, dir) => setQuery((q) => ({ ...q, page: 0, sort: { field, dir } }));
  const handleSort = (field) => {
    if (sort.field === field) setSort(field, sort.dir === "asc" ? "desc" : "asc");
    else setSort(field, field === "title" || field === "category" ? "asc" : "desc");
  };
  const activeFilters = Object.entries(filters).filter(([key, value]) => key !== "q" && value).length;
  const hasFilters = activeFilters > 0 || Boolean(filters.q);

  const items = result?.items || [];
  const selectedItems = items.filter((e) => selected.has(e.id));
  const toggle = (id) => setSelected((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const toggleAll = () => setSelected(selectedItems.length === items.length ? NONE : new Set(items.map((e) => e.id)));

  const runBulk = (expenses, action, value, message) => {
    setBusy(true);
    return api.post("/expenses/bulk", { ids: expenses.map((e) => e.id), action, value })
      .then(() => {
        toast.success(message);
        setDeleting(null);
        setEditing(null);
        reload();
      })
      .catch((err) => toast.error(errorMessage(err, "Couldn't update those expenses.")))
      .finally(() => setBusy(false));
  };

  const exportCsv = () => {
    setExporting(true);
    api.get("/expenses/export", { params: toFilterParams(query), responseType: "blob" })
      .then((res) => {
        download(res.data, `spendwise-expenses-${todayIso()}.csv`);
        toast.success(`${plural(result.totalItems)} exported`);
      })
      .catch(() => toast.error("Couldn't export your expenses. Please try again."))
      .finally(() => setExporting(false));
  };

  const firstShown = result ? result.page * result.size + 1 : 0;
  const sortKey = `${sort.field}-${sort.dir}`;

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="page-header">
        <div>
          <h1>Expenses</h1>
          <p className="page-sub">Search, filter and edit everything you've tracked.</p>
        </div>
        <div className="page-actions">
          <Link to="/recurring" className="btn-secondary only-mobile"><Icon name="repeat" />Recurring</Link>
          <Link to="/import" className="btn-secondary"><Icon name="upload" />Import</Link>
          <button className="btn-secondary" onClick={exportCsv} disabled={exporting || !result?.totalItems}
            title="Download everything that matches the filters"><Icon name="download" />{exporting ? "Exporting…" : "Export"}</button>
          <button className="btn-primary hide-mobile" onClick={quickAdd.open}><Icon name="plus" strokeWidth={2.5} />Add expense</button>
        </div>
      </div>

      <section className="card" aria-label="Filters" style={{ padding: 16 }}>
        <div className="filter-top">
          <div className="field" style={{ flex: 1 }}>
            <label className="field-label" htmlFor="f-search">Search</label>
            <div className="input-search">
              <Icon name="search" size={16} />
              <input id="f-search" className="input-field" placeholder="Title, note or tag" value={filters.q} onChange={setFilter("q", true)} />
            </div>
          </div>
          <button className="btn-secondary filter-toggle" aria-expanded={showFilters} aria-controls="more-filters" onClick={() => setShowFilters((v) => !v)}>
            <Icon name="settings" />Filters{activeFilters > 0 && ` (${activeFilters})`}
          </button>
        </div>
        <div id="more-filters" className={`filters${showFilters ? " open" : ""}`}>
          <div className="field">
            <label className="field-label" htmlFor="f-category">Category</label>
            <select id="f-category" className="input-field" value={filters.category} onChange={setFilter("category")}>
              <option value="">All categories</option>
              {CATEGORY_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
              {filters.category && !CATEGORY_NAMES.includes(filters.category) && <option value={filters.category}>{filters.category}</option>}
            </select>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="f-payment">Paid with</label>
            <select id="f-payment" className="input-field" value={filters.paymentMethod} onChange={setFilter("paymentMethod")}>
              <option value="">Any method</option>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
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
          <div className="field">
            <label className="field-label" htmlFor="f-min">Min amount</label>
            <input id="f-min" type="number" min="0" step="any" className="input-field" placeholder="0" value={filters.min} onChange={setFilter("min", true)} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="f-max">Max amount</label>
            <input id="f-max" type="number" min="0" step="any" className="input-field" placeholder="Any" value={filters.max} onChange={setFilter("max", true)} />
          </div>
          <button className="btn-ghost" onClick={clearFilters} disabled={!hasFilters}>Clear</button>
        </div>
      </section>

      {status.error && (
        <div className="card empty-state" role="alert">
          <strong>{status.error}</strong>
          <button className="btn-secondary" onClick={reload} style={{ marginTop: 12 }}>Try again</button>
        </div>
      )}

      {!status.error && !result && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton" style={{ height: 44 }} />)}
        </div>
      )}

      {!status.error && result && (
        <>
          {selectedItems.length > 0 ? (
            <BulkBar
              items={selectedItems}
              busy={busy}
              onCategory={(c) => runBulk(selectedItems, "SET_CATEGORY", c, `${plural(selectedItems.length)} moved to ${c}`)}
              onTag={(t) => runBulk(selectedItems, "ADD_TAG", t, `Tag added to ${plural(selectedItems.length)}`)}
              onDelete={() => setDeleting(selectedItems)}
              onClear={() => setSelected(NONE)}
            />
          ) : (
            <div className="summary-bar">
              <span aria-live="polite">
                <strong>{plural(result.totalItems)}</strong>{hasFilters ? " found" : ""} · Total <strong>{formatCurrency(result.totalAmount)}</strong>
              </span>
              <select
                className="input-field sort-mobile"
                aria-label="Sort by"
                value={sortKey}
                onChange={(e) => setSort(...e.target.value.split("-"))}
              >
                {!SORT_OPTIONS.some(([key]) => key === sortKey) && <option value={sortKey}>Custom order</option>}
                {SORT_OPTIONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
          )}

          <section className="card" aria-label="Expenses" aria-busy={status.loading}
            style={{ padding: 0, overflow: "hidden", opacity: status.loading ? 0.6 : 1, transition: "opacity .15s" }}>
            {items.length > 0 ? (
              <ExpenseList
                expenses={items}
                sort={sort}
                onSort={handleSort}
                selected={selected}
                onToggle={toggle}
                onToggleAll={toggleAll}
                onEdit={setEditing}
                onDelete={(e) => setDeleting([e])}
              />
            ) : hasFilters ? (
              <div className="empty-state">
                <strong>No expenses match these filters</strong>
                <button className="link-btn" onClick={clearFilters}>Clear filters</button>
              </div>
            ) : (
              <div className="empty-state">
                <strong>No expenses yet</strong>
                Add your first one to get started.
                <div style={{ marginTop: 14 }}><button className="btn-primary" onClick={quickAdd.open}>Add expense</button></div>
              </div>
            )}
          </section>

          {result.totalPages > 1 && (
            <nav className="pager" aria-label="Pages">
              <span>{firstShown}–{firstShown + items.length - 1} of {result.totalItems}</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn-secondary" disabled={page === 0 || status.loading} onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}>Previous</button>
                <button className="btn-secondary" disabled={page >= result.totalPages - 1 || status.loading} onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}>Next</button>
              </div>
            </nav>
          )}
        </>
      )}

      {editing && (
        <EditDrawer expense={editing} onSaved={() => { setEditing(null); reload(); }} onClose={() => setEditing(null)} onDelete={setDeleting} />
      )}

      {deleting && (
        <ConfirmDialog
          title={deleting.length === 1 ? "Delete this expense?" : `Delete ${plural(deleting.length)}?`}
          message={deleting.length === 1
            ? `"${deleting[0].title}" (${formatCurrency(deleting[0].amount)}) will be removed. This can't be undone.`
            : `They total ${formatCurrency(deleting.reduce((sum, e) => sum + Number(e.amount || 0), 0))}. This can't be undone.`}
          busy={busy}
          onConfirm={() => runBulk(deleting, "DELETE", null, deleting.length === 1 ? "Expense deleted" : `${plural(deleting.length)} deleted`)}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

/** The key starts the page again when a link with other filters is opened. */
function ExpensesPage() {
  const { search } = useLocation();
  return <Expenses key={search} search={search} />;
}

export default ExpensesPage;
