import React, { useCallback, useEffect, useState } from "react";
import api from "../api";
import ConfirmDialog from "../components/ConfirmDialog";
import GoalMeter from "../components/GoalMeter";
import Icon from "../components/Icon";
import { useToast } from "../components/Toast";
import { goalProgress } from "../lib/goals";
import { errorMessage, formatCurrency, formatDay, isMoney, todayIso } from "../lib/format";
import { useDialog } from "../lib/useDialog";

function Dialog({ title, onClose, children }) {
  const ref = useDialog(onClose);
  return (
    <>
      <div className="overlay" />
      <div ref={ref} tabIndex={-1} className="dialog" role="dialog" aria-modal="true" aria-labelledby="goal-dialog-title">
        <h2 id="goal-dialog-title" style={{ fontSize: 19, overflowWrap: "anywhere" }}>{title}</h2>
        {children}
      </div>
    </>
  );
}

/** A form that sends one request; `request` returns the promise, or a message when something is not filled in. */
function RequestForm({ request, submitLabel, done, onDone, onClose, children }) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const submit = (event) => {
    event.preventDefault();
    const result = request();
    if (typeof result === "string") { setError(result); return; }
    setError("");
    setSaving(true);
    result
      .then(() => { toast.success(done); onDone(); })
      .catch((err) => { setError(errorMessage(err, "Couldn't save this.")); setSaving(false); });
  };

  return (
    <form className="form-stack" onSubmit={submit} noValidate>
      {children}
      {error && <span className="field-error" role="alert">{error}</span>}
      <div className="dialog-actions">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
        <button className="btn-primary" type="submit" disabled={saving}>{saving ? "Saving…" : submitLabel}</button>
      </div>
    </form>
  );
}

function GoalDialog({ goal, onDone, onClose }) {
  const [name, setName] = useState(goal?.name || "");
  const [target, setTarget] = useState(goal ? Number(goal.target).toFixed(2) : "");
  const [targetDate, setTargetDate] = useState(goal?.targetDate || "");

  const request = () => {
    if (!name.trim()) return "Enter a name, like New laptop";
    if (!isMoney(target)) return "Enter a target with at most 2 decimal places";
    if (targetDate && targetDate !== goal?.targetDate && targetDate <= todayIso()) return "Pick a target date in the future";
    const body = { name: name.trim(), target: Number(target), targetDate: targetDate || null };
    return goal ? api.put(`/goals/${goal.id}`, body) : api.post("/goals", body);
  };

  return (
    <Dialog title={goal ? "Edit goal" : "New goal"} onClose={onClose}>
      <RequestForm request={request} submitLabel={goal ? "Save changes" : "Create goal"} done={goal ? "Goal updated" : "Goal created"} onDone={onDone} onClose={onClose}>
        <div className="field">
          <label className="field-label" htmlFor="goal-name">What are you saving for?</label>
          <input id="goal-name" className="input-field" placeholder="e.g. New laptop" autoComplete="off" maxLength={100} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="goal-target">Target (Rs.)</label>
          <input id="goal-target" className="input-field" inputMode="decimal" autoComplete="off" placeholder="0.00" value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="goal-date">Target date (optional)</label>
          <input id="goal-date" type="date" className="input-field" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
        </div>
      </RequestForm>
    </Dialog>
  );
}

function MoneyDialog({ goal, takeOut, onDone, onClose }) {
  const [amount, setAmount] = useState("");
  const request = () => {
    if (!isMoney(amount)) return "Enter an amount with at most 2 decimal places";
    if (takeOut && Number(amount) > Number(goal.saved)) return `You have saved ${formatCurrency(goal.saved)}`;
    return api.post(`/goals/${goal.id}/entries`, { amount: takeOut ? -Number(amount) : Number(amount), date: todayIso() });
  };
  return (
    <Dialog title={`${takeOut ? "Take money out of" : "Add money to"} ${goal.name}`} onClose={onClose}>
      <p>{formatCurrency(goal.saved)} saved of {formatCurrency(goal.target)}. This doesn't count as an expense.</p>
      <RequestForm request={request} submitLabel={takeOut ? "Take out" : "Add money"} onDone={onDone} onClose={onClose}
        done={`${formatCurrency(amount)} ${takeOut ? "taken out of" : "added to"} ${goal.name}`}>
        <div className="field">
          <label className="field-label" htmlFor="goal-amount">Amount (Rs.)</label>
          <input id="goal-amount" className="input-field" inputMode="decimal" autoComplete="off" placeholder="0.00" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
      </RequestForm>
    </Dialog>
  );
}

function HistoryDialog({ goal, onChanged, onClose }) {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get(`/goals/${goal.id}/entries`)
    .then((res) => setEntries(res.data))
    .catch((err) => setError(errorMessage(err, "Couldn't load the history."))), [goal.id]);
  useEffect(() => { load(); }, [load]);

  const remove = (entry) => {
    setBusy(true);
    setError("");
    api.delete(`/goals/${goal.id}/entries/${entry.id}`)
      .then(() => { onChanged(); return load(); })
      .catch((err) => setError(errorMessage(err, "Couldn't remove this entry.")))
      .finally(() => setBusy(false));
  };

  return (
    <Dialog title={`${goal.name}: history`} onClose={onClose}>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {!entries && !error && <div className="skeleton" style={{ height: 120 }} />}
      {entries?.length === 0 && <p>Nothing has been added yet.</p>}
      {entries?.length > 0 && (
        <div className="row-list goal-history">
          {entries.map((e) => (
            <div className="row-item" key={e.id}>
              <div className="main">
                <div className="title">{e.amount < 0 ? "Taken out" : "Added"}</div>
                <div className="meta">{formatDay(e.date)}</div>
              </div>
              <span className="amount">{e.amount < 0 ? "−" : "+"} {formatCurrency(Math.abs(e.amount))}</span>
              <button className="btn-ghost btn-icon" onClick={() => remove(e)} disabled={busy}
                aria-label={`Remove ${formatCurrency(Math.abs(e.amount))} from ${formatDay(e.date)}`}><Icon name="trash" /></button>
            </div>
          ))}
        </div>
      )}
      <div className="dialog-actions"><button className="btn-secondary" onClick={onClose}>Close</button></div>
    </Dialog>
  );
}

function GoalCard({ goal, onOpen }) {
  const progress = goalProgress(goal);
  const button = (kind, icon, label) => (
    <button className="btn-ghost btn-icon" onClick={() => onOpen(kind, goal)} aria-label={`${label} ${goal.name}`} title={label}><Icon name={icon} /></button>
  );
  return (
    <section className="card goal-card" aria-label={goal.name}>
      <div className="card-head" style={{ marginBottom: 0 }}>
        <h2 className="card-title">{goal.name}</h2>
        <div className="bill-actions">
          {button("history", "list", "History of")}
          {button("edit", "edit", "Edit")}
          {button("delete", "trash", "Delete")}
        </div>
      </div>
      <p className="stat-value" style={{ margin: 0, fontSize: 24 }}>{formatCurrency(goal.saved)}</p>
      <div>
        <div className="share-head"><span className="value">of {formatCurrency(goal.target)}</span><span className="value">{progress.percent}%</span></div>
        <GoalMeter goal={goal} />
      </div>
      <p className={`stat-helper ${progress.tone}`}>{progress.text}</p>
      <div className="goal-actions">
        <button className="btn-secondary" onClick={() => onOpen("add", goal)} aria-label={`Add money to ${goal.name}`}><Icon name="plus" />Add money</button>
        {Number(goal.saved) > 0 && (
          <button className="btn-ghost" onClick={() => onOpen("take", goal)} aria-label={`Take money out of ${goal.name}`}>Take out</button>
        )}
      </div>
    </section>
  );
}

function GoalsPage() {
  const [goals, setGoals] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null); // { kind, goal } of the dialog
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const load = useCallback(() => api.get("/goals")
    .then((res) => { setGoals(res.data); setError(""); })
    .catch((err) => setError(errorMessage(err, "Couldn't load your goals."))), []);
  useEffect(() => { load(); }, [load]);

  const close = () => setOpen(null);
  const done = () => { close(); load(); };
  const remove = () => {
    setBusy(true);
    api.delete(`/goals/${open.goal.id}`)
      .then(() => { toast.success(`${open.goal.name} deleted`); done(); })
      .catch((err) => toast.error(errorMessage(err, "Couldn't delete this goal.")))
      .finally(() => setBusy(false));
  };

  const newButton = <button className="btn-primary" onClick={() => setOpen({ kind: "new" })}><Icon name="plus" strokeWidth={2.5} />New goal</button>;

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="page-header">
        <div>
          <h1>Goals</h1>
          <p className="page-sub">Save towards something, a bit at a time.</p>
        </div>
        {goals?.length > 0 && newButton}
      </div>

      {error && (
        <div className="card empty-state" role="alert">
          <strong>{error}</strong>
          <button className="btn-secondary" onClick={load} style={{ marginTop: 12 }}>Try again</button>
        </div>
      )}
      {!error && !goals && <div className="skeleton" style={{ height: 240 }} />}
      {!error && goals?.length === 0 && (
        <div className="card empty-state">
          <strong>No goals yet</strong>
          A laptop, a trip, an emergency fund: set a target and track how close you are.
          <div style={{ marginTop: 14 }}>{newButton}</div>
        </div>
      )}
      {!error && goals?.length > 0 && (
        <div className="goal-grid">
          {goals.map((goal) => <GoalCard key={goal.id} goal={goal} onOpen={(kind, g) => setOpen({ kind, goal: g })} />)}
        </div>
      )}

      {(open?.kind === "new" || open?.kind === "edit") && <GoalDialog goal={open.goal} onDone={done} onClose={close} />}
      {(open?.kind === "add" || open?.kind === "take") && <MoneyDialog goal={open.goal} takeOut={open.kind === "take"} onDone={done} onClose={close} />}
      {open?.kind === "history" && <HistoryDialog goal={open.goal} onChanged={load} onClose={close} />}
      {open?.kind === "delete" && (
        <ConfirmDialog title={`Delete ${open.goal.name}?`} message="The goal and its history will be removed. This can't be undone."
          busy={busy} onConfirm={remove} onCancel={close} />
      )}
    </div>
  );
}

export default GoalsPage;
