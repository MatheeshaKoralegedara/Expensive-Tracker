import React, { useEffect, useId, useRef, useState } from "react";
import api from "../api";
import { CATEGORIES } from "../lib/categories";
import { PAYMENT_METHODS } from "../lib/payments";
import { budgetWarnings } from "../lib/budgets";
import { errorMessage, todayIso, yesterdayIso } from "../lib/format";
import { useToast } from "./Toast";
import Icon from "./Icon";

const EMPTY = { title: "", amount: "", category: "", date: "", paymentMethod: "", note: "", tags: "" };

function fromExpense(expense) {
  if (!expense) return { ...EMPTY, date: todayIso() };
  return {
    title: expense.title || "",
    amount: expense.amount != null ? Number(expense.amount).toFixed(2) : "",
    category: expense.category || "",
    date: String(expense.date || "").slice(0, 10),
    paymentMethod: expense.paymentMethod || "",
    note: expense.note || "",
    tags: (expense.tags || []).join(", "),
  };
}

/** "#Family, work" -> ["family", "work"] */
function parseTags(text) {
  const tags = text.split(",").map((t) => t.trim().replace(/^#+/, "").trim().toLowerCase()).filter(Boolean);
  return [...new Set(tags)];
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
  const tags = parseTags(values.tags);
  if (tags.length > 10) errors.tags = "Use at most 10 tags";
  else if (tags.some((t) => t.length > 30)) errors.tags = "Each tag must be at most 30 characters";
  return errors;
}

function matchSuggestions(suggestions, title) {
  const q = title.trim().toLowerCase();
  return suggestions
    .filter((s) => !q || (s.title.toLowerCase().includes(q) && s.title.toLowerCase() !== q))
    .slice(0, 4);
}

/**
 * Add or edit an expense. Pass `expense` to edit. `allowAnother` adds a "Save & add another"
 * button; `onSaved(expense, another)` says which button was used.
 */
function ExpenseForm({ expense, onSaved, onCancel, allowAnother = false }) {
  const [values, setValues] = useState(() => fromExpense(expense));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [showMore, setShowMore] = useState(() => Boolean(expense?.note || expense?.tags?.length));
  const [suggestions, setSuggestions] = useState([]);
  const toast = useToast();
  const amountRef = useRef(null);
  const isEdit = Boolean(expense);
  const uid = useId();
  const id = (name) => `${uid}-${name}`;

  useEffect(() => {
    setValues(fromExpense(expense));
    setErrors({});
    setShowMore(Boolean(expense?.note || expense?.tags?.length));
  }, [expense]);

  useEffect(() => {
    if (isEdit) return;
    // Suggestions are a convenience: if they fail to load, the form works without them.
    api.get("/expenses/suggestions").then((res) => setSuggestions(res.data || [])).catch(() => {});
  }, [isEdit]);

  const set = (field) => (value) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const applySuggestion = (s) => {
    setValues((v) => ({
      ...v,
      title: s.title,
      category: s.category || v.category,
      paymentMethod: s.paymentMethod || v.paymentMethod,
    }));
    setErrors((e) => ({ ...e, title: undefined, category: undefined }));
    if (!values.amount) amountRef.current?.focus();
  };

  const save = (another) => {
    if (saving) return;
    const found = validate(values);
    setErrors(found);
    if (found.tags) setShowMore(true);
    if (Object.keys(found).length) return;

    setSaving(true);
    const payload = {
      title: values.title.trim(),
      amount: Number(values.amount),
      category: values.category,
      date: values.date,
      paymentMethod: values.paymentMethod || null,
      note: values.note.trim() || null,
      tags: parseTags(values.tags),
    };
    const request = isEdit ? api.put(`/expenses/${expense.id}`, payload) : api.post("/expenses", payload);

    request
      .then((res) => {
        toast.success(isEdit ? "Expense updated" : "Expense added");
        if (!isEdit) {
          // The next one is often from the same day and paid the same way.
          setValues({ ...EMPTY, date: values.date, paymentMethod: values.paymentMethod });
          setSuggestions((list) => [
            { title: payload.title, category: payload.category, paymentMethod: payload.paymentMethod },
            ...list.filter((s) => s.title.toLowerCase() !== payload.title.toLowerCase()),
          ]);
          amountRef.current?.focus();
          // The expense is already saved, so a failed budget check stays quiet.
          budgetWarnings(payload).then((list) => list.forEach((message) => toast.warn(message))).catch(() => {});
        }
        onSaved?.(res.data, another);
      })
      .catch((err) => {
        const serverErrors = err.response?.data?.errors;
        if (serverErrors) {
          const tagError = Object.entries(serverErrors).find(([key]) => key.startsWith("tags"));
          setErrors(tagError ? { ...serverErrors, tags: tagError[1] } : serverErrors);
          if (tagError || serverErrors.note) setShowMore(true);
        }
        toast.error(errorMessage(err, "Couldn't save the expense."));
      })
      .finally(() => setSaving(false));
  };

  const isToday = values.date === todayIso();
  const isYesterday = values.date === yesterdayIso();
  const matches = isEdit ? [] : matchSuggestions(suggestions, values.title);

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(false); }} className="form-stack" noValidate>
      <div className="field">
        <label className="field-label" htmlFor={id("amount")}>Amount</label>
        <div className="amount-input">
          <span aria-hidden="true">Rs.</span>
          <input
            id={id("amount")}
            ref={amountRef}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={values.amount}
            onChange={(e) => set("amount")(e.target.value)}
            aria-invalid={Boolean(errors.amount)}
            aria-describedby={errors.amount ? id("amount-error") : undefined}
            autoFocus={!isEdit}
          />
        </div>
        {errors.amount && <span id={id("amount-error")} className="field-error">{errors.amount}</span>}
      </div>

      <div className="field">
        <label className="field-label" htmlFor={id("title")}>What was it for?</label>
        <input
          id={id("title")}
          className={`input-field${errors.title ? " invalid" : ""}`}
          placeholder="e.g. Groceries at Keells"
          autoComplete="off"
          maxLength={100}
          value={values.title}
          onChange={(e) => set("title")(e.target.value)}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? id("title-error") : undefined}
        />
        {errors.title && <span id={id("title-error")} className="field-error">{errors.title}</span>}
        {matches.length > 0 && (
          <div className="suggestions" role="group" aria-label="Used before">
            {matches.map((s) => (
              <button key={s.title} type="button" className="suggestion" onClick={() => applySuggestion(s)}>
                <strong>{s.title}</strong> · {s.category}
              </button>
            ))}
          </div>
        )}
      </div>

      <fieldset className="field-group">
        <legend className="field-label">Category</legend>
        <div className="chip-grid">
          {CATEGORIES.map(({ name, color }) => (
            <button key={name} type="button" className="chip" aria-pressed={values.category === name} onClick={() => set("category")(name)}>
              <span className="dot" style={{ background: color }} />
              {name}
            </button>
          ))}
        </div>
        {errors.category && <span className="field-error">{errors.category}</span>}
      </fieldset>

      <div className="field">
        <label className="field-label" htmlFor={id("date")}>Date</label>
        <div className="chip-row">
          <button type="button" className="chip" aria-pressed={isToday} onClick={() => set("date")(todayIso())}>Today</button>
          <button type="button" className="chip" aria-pressed={isYesterday} onClick={() => set("date")(yesterdayIso())}>Yesterday</button>
          <input
            id={id("date")}
            type="date"
            className={`input-field${errors.date ? " invalid" : ""}`}
            style={{ flex: "1 1 150px", width: "auto" }}
            value={values.date}
            onChange={(e) => set("date")(e.target.value)}
          />
        </div>
        {errors.date && <span className="field-error">{errors.date}</span>}
      </div>

      <fieldset className="field-group">
        <legend className="field-label">Paid with (optional)</legend>
        <div className="chip-row">
          {PAYMENT_METHODS.map((name) => (
            <button
              key={name}
              type="button"
              className="chip"
              aria-pressed={values.paymentMethod === name}
              onClick={() => set("paymentMethod")(values.paymentMethod === name ? "" : name)}
            >
              {name}
            </button>
          ))}
        </div>
      </fieldset>

      {showMore ? (
        <>
          <div className="field">
            <label className="field-label" htmlFor={id("note")}>Note (optional)</label>
            <textarea
              id={id("note")}
              className={`input-field${errors.note ? " invalid" : ""}`}
              rows={2}
              maxLength={500}
              value={values.note}
              onChange={(e) => set("note")(e.target.value)}
            />
            {errors.note && <span className="field-error">{errors.note}</span>}
          </div>
          <div className="field">
            <label className="field-label" htmlFor={id("tags")}>Tags (optional)</label>
            <input
              id={id("tags")}
              className={`input-field${errors.tags ? " invalid" : ""}`}
              placeholder="family, work"
              autoComplete="off"
              value={values.tags}
              onChange={(e) => set("tags")(e.target.value)}
              aria-describedby={id("tags-hint")}
            />
            <span id={id("tags-hint")} className={errors.tags ? "field-error" : "field-hint"}>
              {errors.tags || "Separate tags with commas."}
            </span>
          </div>
        </>
      ) : (
        <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={() => setShowMore(true)}>
          <Icon name="plus" size={14} /> Add a note or tags
        </button>
      )}

      <div className="form-actions">
        {onCancel && <button type="button" className="btn-secondary" onClick={onCancel} disabled={saving}>Cancel</button>}
        {allowAnother && (
          <button type="button" className="btn-secondary" onClick={() => save(true)} disabled={saving}>Save &amp; add another</button>
        )}
        <button className="btn-primary" type="submit" disabled={saving}>
          {saving ? "Saving…" : isEdit ? "Save changes" : "Add expense"}
        </button>
      </div>
    </form>
  );
}

export default ExpenseForm;
