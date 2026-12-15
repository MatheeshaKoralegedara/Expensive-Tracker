import React from "react";
import Icon from "./Icon";
import { categoryColor } from "../lib/categories";
import { formatCurrency, formatDay } from "../lib/format";

function CategoryBadge({ name }) {
  return (
    <span className="cat-badge">
      <span className="dot" style={{ background: categoryColor(name) }} />
      {name}
    </span>
  );
}

function Details({ expense }) {
  if (!expense.note && !expense.tags?.length) return null;
  return (
    <div className="expense-details">
      {expense.note && <span className="expense-note">{expense.note}</span>}
      {expense.tags?.map((t) => <span key={t} className="tag">#{t}</span>)}
    </div>
  );
}

function SortHeader({ field, label, sort, onSort, className, width }) {
  const active = sort.field === field;
  return (
    <th scope="col" className={className} style={{ width }} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" className={`sort-btn${active ? " active" : ""}`} onClick={() => onSort(field)}>
        {label}
        <span aria-hidden="true">{active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}</span>
      </button>
    </th>
  );
}

/**
 * Expenses as a table on wide screens and as tappable cards on phones
 * (CSS decides which one shows).
 */
function ExpenseList({ expenses, sort, onSort, selected, onToggle, onToggleAll, onEdit, onDelete }) {
  const allSelected = expenses.length > 0 && expenses.every((e) => selected.has(e.id));
  const someSelected = !allSelected && expenses.some((e) => selected.has(e.id));

  return (
    <>
      <div className="table-wrap">
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: 48 }}>
                <input
                  type="checkbox"
                  className="check"
                  aria-label="Select all on this page"
                  checked={allSelected}
                  ref={(node) => { if (node) node.indeterminate = someSelected; }}
                  onChange={onToggleAll}
                />
              </th>
              <SortHeader field="title" label="Expense" width="34%" sort={sort} onSort={onSort} />
              <SortHeader field="category" label="Category" sort={sort} onSort={onSort} />
              <SortHeader field="date" label="Date" sort={sort} onSort={onSort} />
              <th scope="col">Paid with</th>
              <SortHeader field="amount" label="Amount" className="num" sort={sort} onSort={onSort} />
              <th scope="col" style={{ width: 110 }}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {expenses.map((e) => (
              <tr key={e.id} className={selected.has(e.id) ? "selected" : undefined}>
                <td>
                  <input type="checkbox" className="check" aria-label={`Select ${e.title}`} checked={selected.has(e.id)} onChange={() => onToggle(e.id)} />
                </td>
                <th scope="row">
                  <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{e.title}</div>
                  <Details expense={e} />
                </th>
                <td><CategoryBadge name={e.category} /></td>
                <td className="muted">{formatDay(e.date)}</td>
                <td className="muted">{e.paymentMethod || "—"}</td>
                <td className="num amount">{formatCurrency(e.amount)}</td>
                <td>
                  <div className="row-actions">
                    <button className="btn-ghost btn-icon" onClick={() => onEdit(e)} aria-label={`Edit ${e.title}`}>
                      <Icon name="edit" />
                    </button>
                    <button className="btn-ghost btn-icon" onClick={() => onDelete(e)} aria-label={`Delete ${e.title}`}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="expense-cards">
        {expenses.map((e) => (
          <div key={e.id} className={`expense-card${selected.has(e.id) ? " selected" : ""}`}>
            <label className="check-target">
              <input type="checkbox" className="check" aria-label={`Select ${e.title}`} checked={selected.has(e.id)} onChange={() => onToggle(e.id)} />
            </label>
            <button className="expense-card-main" onClick={() => onEdit(e)} aria-label={`Edit ${e.title}, ${formatCurrency(e.amount)}`}>
              <div className="cat-icon" style={{ background: categoryColor(e.category) }} aria-hidden="true">
                {(e.title || "?").charAt(0).toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.title}</div>
                <div className="expense-meta">{[e.category, formatDay(e.date), e.paymentMethod].filter(Boolean).join(" · ")}</div>
                <Details expense={e} />
              </div>
              <span className="amount">{formatCurrency(e.amount)}</span>
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

export default ExpenseList;
