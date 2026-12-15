import React, { useState } from "react";
import api from "../api";
import { CATEGORY_NAMES } from "../lib/categories";
import { PAYMENT_METHODS } from "../lib/payments";
import { errorMessage, isMoney, todayIso } from "../lib/format";
import { FREQUENCIES, withToday } from "../lib/recurring";
import { useToast } from "./Toast";

function startFrom(item) {
  return {
    title: item?.title || "",
    amount: item ? Number(item.amount).toFixed(2) : "",
    category: item?.category || "",
    paymentMethod: item?.paymentMethod || "",
    frequency: item?.frequency || "MONTHLY",
    nextDate: item?.nextDate || todayIso(),
    endDate: item?.endDate || "",
    autoAdd: item ? item.autoAdd : true,
  };
}

function validate(v) {
  const errors = {};
  if (!v.title.trim()) errors.title = "Enter a name, like Rent";
  if (!isMoney(v.amount)) errors.amount = "Enter an amount with at most 2 decimal places";
  if (!v.category) errors.category = "Pick a category";
  if (!v.nextDate) errors.nextDate = "Pick a date";
  else if (v.endDate && v.endDate < v.nextDate) errors.endDate = "Must be on or after the next date";
  return errors;
}

function Field({ id, label, error, children }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      {React.cloneElement(children, {
        id,
        className: `input-field${error ? " invalid" : ""}`,
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? `${id}-error` : undefined,
      })}
      {error && <span id={`${id}-error`} className="field-error">{error}</span>}
    </div>
  );
}

const MODES = [
  [true, "Add automatically", "Saved as an expense on the due date. Best for fixed amounts."],
  [false, "Ask me first", "You confirm the amount each time. Best for bills that change."],
];

/** Add or edit a recurring expense. Pass `item` to edit. */
function RecurringForm({ item, onSaved, onCancel }) {
  const [values, setValues] = useState(() => startFrom(item));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const change = (field, value) => {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const input = (field) => ({ value: values[field], onChange: (e) => change(field, e.target.value) });

  const save = (event) => {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    const payload = {
      ...values,
      title: values.title.trim(),
      amount: Number(values.amount),
      paymentMethod: values.paymentMethod || null,
      endDate: values.endDate || null,
    };
    (item ? api.put(`/recurring/${item.id}`, payload, withToday()) : api.post("/recurring", payload, withToday()))
      .then(() => {
        toast.success(item ? "Changes saved" : `${payload.title} will repeat from now on`);
        onSaved();
      })
      .catch((err) => {
        setErrors(err.response?.data?.errors || {});
        toast.error(errorMessage(err, "Couldn't save this recurring expense."));
        setSaving(false);
      });
  };

  const arrived = values.nextDate && values.nextDate <= todayIso();

  return (
    <form className="form-stack" onSubmit={save} noValidate>
      <Field id="r-title" label="Name" error={errors.title}>
        <input placeholder="e.g. Rent" autoComplete="off" maxLength={100} autoFocus={!item} {...input("title")} />
      </Field>
      <div className="form-row">
        <Field id="r-amount" label={values.autoAdd ? "Amount (Rs.)" : "Usual amount (Rs.)"} error={errors.amount}>
          <input inputMode="decimal" autoComplete="off" placeholder="0.00" {...input("amount")} />
        </Field>
        <Field id="r-category" label="Category" error={errors.category}>
          <select {...input("category")}>
            <option value="" disabled>Choose…</option>
            {CATEGORY_NAMES.map((c) => <option key={c} value={c}>{c}</option>)}
            {values.category && !CATEGORY_NAMES.includes(values.category) && <option value={values.category}>{values.category}</option>}
          </select>
        </Field>
        <Field id="r-frequency" label="Repeats">
          <select {...input("frequency")}>
            {FREQUENCIES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </Field>
        <Field id="r-payment" label="Paid with (optional)">
          <select {...input("paymentMethod")}>
            <option value="">Not set</option>
            {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </Field>
        <Field id="r-next" label="Next date" error={errors.nextDate}><input type="date" {...input("nextDate")} /></Field>
        <Field id="r-end" label="End date (optional)" error={errors.endDate}><input type="date" min={values.nextDate || undefined} {...input("endDate")} /></Field>
      </div>

      <fieldset className="field-group">
        <legend className="field-label">When it's due</legend>
        {MODES.map(([value, label, hint]) => (
          <label key={label} className="choice">
            <input type="radio" name="r-mode" checked={values.autoAdd === value} onChange={() => change("autoAdd", value)} />
            <span><strong>{label}</strong><span className="field-hint">{hint}</span></span>
          </label>
        ))}
      </fieldset>
      {values.autoAdd && arrived && (
        <p className="field-hint" style={{ margin: 0 }}>The next date has arrived, so saving this also adds the expense.</p>
      )}

      <div className="form-actions">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={saving}>Cancel</button>
        <button className="btn-primary" type="submit" disabled={saving}>{saving ? "Saving…" : item ? "Save changes" : "Add recurring expense"}</button>
      </div>
    </form>
  );
}

export default RecurringForm;
