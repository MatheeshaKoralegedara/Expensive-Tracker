import React, { useState } from "react";
import api from "../api";
import { useToast } from "./Toast";
import { budgetWarnings } from "../lib/budgets";
import { categoryColor } from "../lib/categories";
import { errorMessage, formatCurrency, isMoney, todayIso } from "../lib/format";
import { dueText } from "../lib/recurring";
import { useDialog } from "../lib/useDialog";

function PayDialog({ bill, onPaid, onClose }) {
  const ref = useDialog(onClose);
  const toast = useToast();
  const today = todayIso();
  const [amount, setAmount] = useState(Number(bill.amount).toFixed(2));
  // A bill paid early is paid today; a late one belongs to the day it was due.
  const [date, setDate] = useState(bill.date < today ? bill.date : today);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const pay = (event) => {
    event.preventDefault();
    if (!isMoney(amount)) return setError("Enter an amount with at most 2 decimal places");
    if (!date) return setError("Pick a date");
    setSaving(true);
    return api.post(`/recurring/${bill.id}/pay`, { dueDate: bill.date, amount: Number(amount), date })
      .then(() => {
        toast.success(`${bill.title} added to your expenses`);
        budgetWarnings({ amount: Number(amount), category: bill.category, date })
          .then((list) => list.forEach((message) => toast.warn(message))).catch(() => {});
        onPaid();
      })
      .catch((err) => { setError(errorMessage(err, "Couldn't save this payment.")); setSaving(false); });
  };

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div ref={ref} tabIndex={-1} className="dialog" role="dialog" aria-modal="true" aria-labelledby="pay-title">
        <h2 id="pay-title" style={{ fontSize: 19 }}>Pay {bill.title}</h2>
        <p>{dueText(bill.date)}. This saves it as an expense.</p>
        <form className="form-stack" onSubmit={pay} noValidate>
          <div className="field">
            <label className="field-label" htmlFor="pay-amount">Amount (Rs.)</label>
            <input id="pay-amount" className="input-field" inputMode="decimal" autoComplete="off" autoFocus value={amount}
              onFocus={(e) => e.target.select()} onChange={(e) => { setAmount(e.target.value); setError(""); }} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="pay-date">Expense date</label>
            <input id="pay-date" type="date" className="input-field" value={date} onChange={(e) => { setDate(e.target.value); setError(""); }} />
          </div>
          {error && <span className="field-error" role="alert">{error}</span>}
          <div className="dialog-actions">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
            <button className="btn-primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save expense"}</button>
          </div>
        </form>
      </div>
    </>
  );
}

/** Bills that are waiting or due soon. `onChanged` runs after one is paid or skipped. */
function UpcomingBills({ bills, onChanged }) {
  const [paying, setPaying] = useState(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const skip = (bill) => {
    setBusy(true);
    api.post(`/recurring/${bill.id}/skip`, null, { params: { dueDate: bill.date } })
      .then(() => { toast.success(`${bill.title} skipped this time`); onChanged(); })
      .catch((err) => toast.error(errorMessage(err, "Couldn't skip this bill.")))
      .finally(() => setBusy(false));
  };

  return (
    <>
      <div className="row-list">
        {bills.map((bill) => (
          <div className="row-item bill-row" key={`${bill.id}-${bill.date}`}>
            <span className="dot" style={{ background: categoryColor(bill.category) }} />
            <div className="main">
              <div className="title">{bill.title}</div>
              <div className={`meta${bill.waiting > 0 ? " due" : ""}`}>
                {dueText(bill.date)}
                {bill.waiting > 1 && ` · ${bill.waiting} payments waiting`}
                {!bill.payable && bill.waiting === 0 && " · Automatic"}
              </div>
            </div>
            <span className="amount">{formatCurrency(bill.amount)}</span>
            {bill.payable && (
              <div className="bill-actions">
                <button className={`${bill.waiting > 0 ? "btn-primary" : "btn-secondary"} btn-sm`} onClick={() => setPaying(bill)}
                  disabled={busy} aria-label={`Pay ${bill.title}`}>Pay</button>
                <button className="btn-ghost btn-sm" onClick={() => skip(bill)} disabled={busy} aria-label={`Skip ${bill.title}`}>Skip</button>
              </div>
            )}
          </div>
        ))}
      </div>
      {paying && <PayDialog bill={paying} onClose={() => setPaying(null)} onPaid={() => { setPaying(null); onChanged(); }} />}
    </>
  );
}

export default UpcomingBills;
