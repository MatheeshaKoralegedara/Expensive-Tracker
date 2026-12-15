import React, { useEffect, useState } from "react";
import api from "../api";
import Icon from "../components/Icon";
import { useToast } from "../components/Toast";
import { useSignOut } from "../components/Sidebar";
import { errorMessage, formatCurrency } from "../lib/format";

function ProfileRow({ label, children }) {
  return (
    <div className="row-item" style={{ justifyContent: "space-between" }}>
      <span style={{ color: "var(--text-muted)" }}>{label}</span>
      <strong style={{ textAlign: "right", overflowWrap: "anywhere" }}>{children}</strong>
    </div>
  );
}

function SettingsPage() {
  const [profile, setProfile] = useState(null);
  const [weeklyBudget, setWeeklyBudget] = useState("");
  const [status, setStatus] = useState({ loading: true, error: "" });
  const [budgetError, setBudgetError] = useState("");
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const signOut = useSignOut();

  useEffect(() => {
    api.get("/users/me")
      .then((res) => {
        setProfile(res.data);
        setWeeklyBudget(Number(res.data.weeklyBudget) > 0 ? String(res.data.weeklyBudget) : "");
        setStatus({ loading: false, error: "" });
      })
      .catch((err) => setStatus({ loading: false, error: errorMessage(err, "Couldn't load your settings.") }));
  }, []);

  const handleSubmit = (event) => {
    event.preventDefault();
    const value = weeklyBudget === "" ? 0 : Number(weeklyBudget);
    if (Number.isNaN(value) || value < 0) {
      setBudgetError("Enter zero or a positive amount");
      return;
    }
    setBudgetError("");
    setSaving(true);
    api.put("/users/me/budget", { weeklyBudget: value })
      .then((res) => {
        setProfile(res.data);
        toast.success(value > 0 ? `Weekly budget set to ${formatCurrency(value)}` : "Weekly budget removed");
      })
      .catch((err) => toast.error(errorMessage(err, "Couldn't update your budget.")))
      .finally(() => setSaving(false));
  };

  if (status.loading) {
    return <div className="grid grid-2">{[1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 260 }} />)}</div>;
  }

  if (status.error) {
    return <div className="card empty-state" role="alert"><strong>{status.error}</strong></div>;
  }

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="page-header">
        <div>
          <h1>Settings</h1>
          <p className="page-sub">Your account and spending limits.</p>
        </div>
      </div>

      <div className="grid grid-2">
        <section className="card" aria-labelledby="profile-title">
          <h2 id="profile-title" className="card-title" style={{ marginBottom: 8 }}>Profile</h2>
          <div className="row-list">
            <ProfileRow label="Name">{profile.firstName} {profile.lastName}</ProfileRow>
            <ProfileRow label="Username">@{profile.username}</ProfileRow>
            <ProfileRow label="Email">{profile.email}</ProfileRow>
            <ProfileRow label="Email status">
              <span style={{ color: profile.isEmailVerified ? "var(--good-text)" : "var(--warn-text)" }}>
                {profile.isEmailVerified ? "Verified" : "Not verified"}
              </span>
            </ProfileRow>
          </div>
        </section>

        <section className="card" aria-labelledby="budget-title">
          <h2 id="budget-title" className="card-title">Weekly budget</h2>
          <p className="page-sub" style={{ margin: "6px 0 18px", lineHeight: 1.5 }}>
            The dashboard compares the last 7 days of spending with this amount. Leave it empty to turn it off.
          </p>
          <form onSubmit={handleSubmit} className="form-stack" noValidate>
            <div className="field">
              <label className="field-label" htmlFor="weekly-budget">Amount (Rs.)</label>
              <input
                id="weekly-budget"
                className={`input-field${budgetError ? " invalid" : ""}`}
                inputMode="decimal"
                placeholder="e.g. 15000"
                value={weeklyBudget}
                onChange={(e) => { setWeeklyBudget(e.target.value); setBudgetError(""); }}
                aria-invalid={Boolean(budgetError)}
                aria-describedby={budgetError ? "budget-error" : undefined}
              />
              {budgetError && <span id="budget-error" className="field-error">{budgetError}</span>}
            </div>
            <button className="btn-primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save budget"}</button>
          </form>
        </section>
      </div>

      <section className="card" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 className="card-title">Sign out</h2>
          <p className="page-sub">You'll need your password to sign back in.</p>
        </div>
        <button className="btn-secondary" onClick={signOut}><Icon name="logout" />Sign out</button>
      </section>
    </div>
  );
}

export default SettingsPage;
