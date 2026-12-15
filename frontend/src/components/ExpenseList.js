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

/**
 * Expenses as a table on wide screens and as tappable cards on phones
 * (CSS decides which one shows).
 */
function ExpenseList({ expenses, onEdit, onDelete }) {
  return (
    <>
      <div className="table-wrap">
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: "40%" }}>Expense</th>
              <th scope="col" style={{ width: "20%" }}>Category</th>
              <th scope="col" style={{ width: "14%" }}>Date</th>
              <th scope="col" className="num" style={{ width: "14%" }}>Amount</th>
              <th scope="col" style={{ width: "12%" }}><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {expenses.map((e) => (
              <tr key={e.id}>
                <th scope="row" style={{ fontWeight: 600 }}>{e.title}</th>
                <td><CategoryBadge name={e.category} /></td>
                <td className="muted">{formatDay(e.date)}</td>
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
          <button key={e.id} className="expense-card" onClick={() => onEdit(e)} aria-label={`Edit ${e.title}, ${formatCurrency(e.amount)}`}>
            <div className="cat-icon" style={{ background: categoryColor(e.category) }} aria-hidden="true">
              {(e.title || "?").charAt(0).toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.title}</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{e.category} · {formatDay(e.date)}</div>
            </div>
            <span className="amount">{formatCurrency(e.amount)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

export default ExpenseList;
