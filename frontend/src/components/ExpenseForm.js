import React, { useEffect, useRef, useState } from "react";
import api from "../api";
import { CATEGORIES } from "../lib/categories";
import { errorMessage, todayIso, yesterdayIso } from "../lib/format";
import { useToast } from "./Toast";

const EMPTY = { title: "", amount: "", category: "", date: "" };

function fromExpense(expense) {
  if (!expense) return { ...EMPTY, date: todayIso() };
  return {
    title: expense.title || "",
    amount: expense.amount != null ? String(expense.amount) : "",
    category: expense.category || "",
    date: String(expense.date || "").slice(0, 10),
  };
}

function validate(values) {
  const errors = {};
  if (!values.title.trim()) errors.title = "Enter what the expense was for";
  const amount = Number(values.amount);
  if (values.amount === "" || Number.isNaN(amount)) errors.amount = "Enter an amount";
  else if (amount <= 0) errors.amount = "Amount must be more than zero";
  else if (!/^\d+(\.\d{1,2})?$/.test(String(values.amount).trim())) errors.amount = "Use at most 2 decimal places";
  if (!values.category) errors.category = "Pick a category";
  if (!values.date) errors.date = "Pick a date";
  return errors;
}

/**
 * Add or edit an expense. Pass `expense` to edit; `onSaved` gets the saved expense.
 */
function ExpenseForm({ expense, onSaved, onCancel, submitLabel }) {
  const [values, setValues] = useState(() => fromExpense(expense));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const titleRef = useRef(null);
  const isEdit = Boolean(expense);

  useEffect(() => {
    setValues(fromExpense(expense));
    setErrors({});
  }, [expense]);

  const set = (field) => (value) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    const payload = {
      title: values.title.trim(),
      amount: Number(values.amount),
      category: values.category,
      date: values.date,
    };
    const request = isEdit ? api.put(`/expenses/${expense.id}`, payload) : api.post("/expenses", payload);

    request
      .then((res) => {
        toast.success(isEdit ? "Expense updated" : "Expense added");
        if (!isEdit) {
          setValues({ ...EMPTY, date: values.date });
          titleRef.current?.focus();
        }
        onSaved?.(res.data);
      })
      .catch((err) => {
        const serverErrors = err.response?.data?.errors;
        if (serverErrors) setErrors(serverErrors);
        toast.error(errorMessage(err, "Couldn't save the expense."));
      })
      .finally(() => setSaving(false));
  };

  const isToday = values.date === todayIso();
  const isYesterday = values.date === yesterdayIso();

  return (
    <form onSubmit={handleSubmit} className="form-stack" noValidate>
      <div className="field">
        <label className="field-label" htmlFor="expense-amount">Amount</label>
        <div className="amount-input">
          <span aria-hidden="true">Rs.</span>
          <input
            id="expense-amount"
            inputMode="decimal"
            placeholder="0.00"
            value={values.amount}
            onChange={(e) => set("amount")(e.target.value)}
            aria-invalid={Boolean(errors.amount)}
            aria-describedby={errors.amount ? "amount-error" : undefined}
            autoFocus={!isEdit}
          />
        </div>
        {errors.amount && <span id="amount-error" className="field-error">{errors.amount}</span>}
      </div>

      <div className="field">
        <label className="field-label" htmlFor="expense-title">What was it for?</label>
        <input
          id="expense-title"
          ref={titleRef}
          className={`input-field${errors.title ? " invalid" : ""}`}
          placeholder="e.g. Groceries at Keells"
          maxLength={100}
          value={values.title}
          onChange={(e) => set("title")(e.target.value)}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? "title-error" : undefined}
        />
        {errors.title && <span id="title-error" className="field-error">{errors.title}</span>}
      </div>

      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="field-label" style={{ marginBottom: 6 }}>Category</legend>
        <div className="chip-grid">
          {CATEGORIES.map(({ name, color }) => (
            <button
              key={name}
              type="button"
              className="chip"
              aria-pressed={values.category === name}
              onClick={() => set("category")(name)}
            >
              <span className="dot" style={{ background: color }} />
              {name}
            </button>
          ))}
        </div>
        {errors.category && <span className="field-error">{errors.category}</span>}
      </fieldset>

      <div className="field">
        <label className="field-label" htmlFor="expense-date">Date</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button type="button" className="chip" aria-pressed={isToday} onClick={() => set("date")(todayIso())}>Today</button>
          <button type="button" className="chip" aria-pressed={isYesterday} onClick={() => set("date")(yesterdayIso())}>Yesterday</button>
          <input
            id="expense-date"
            type="date"
            className={`input-field${errors.date ? " invalid" : ""}`}
            style={{ flex: "1 1 160px", width: "auto" }}
            value={values.date}
            onChange={(e) => set("date")(e.target.value)}
          />
        </div>
        {errors.date && <span className="field-error">{errors.date}</span>}
      </div>

      <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
        {onCancel && <button type="button" className="btn-secondary" onClick={onCancel} disabled={saving}>Cancel</button>}
        <button className="btn-primary" type="submit" disabled={saving} style={{ flex: 1 }}>
          {saving ? "Saving…" : submitLabel || (isEdit ? "Save changes" : "Add expense")}
        </button>
      </div>
    </form>
  );
}

export default ExpenseForm;
