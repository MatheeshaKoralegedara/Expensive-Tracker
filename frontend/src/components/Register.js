import React, { useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import AuthLayout from "./AuthLayout";
import Icon from "./Icon";
import ResendVerification from "./ResendVerification";
import { errorMessage } from "../lib/format";

const SPECIAL = /[@$!%*?&]/;

function passwordChecks(pwd) {
  return [
    { ok: pwd.length >= 8, label: "8+ characters" },
    { ok: /[A-Z]/.test(pwd), label: "Uppercase letter" },
    { ok: /[a-z]/.test(pwd), label: "Lowercase letter" },
    { ok: /\d/.test(pwd), label: "Number" },
    { ok: SPECIAL.test(pwd), label: "Special (@$!%*?&)" },
  ];
}

function validate(form) {
  const errors = {};
  if (!form.username.trim()) errors.username = "Username is required";
  else if (form.username.length < 3 || form.username.length > 20) errors.username = "Use 3–20 characters";
  else if (!/^[a-zA-Z0-9_]+$/.test(form.username)) errors.username = "Only letters, numbers and _";

  if (!form.email.trim()) errors.email = "Email is required";
  else if (!/^[A-Za-z0-9+_.-]+@(.+)$/.test(form.email)) errors.email = "Enter a valid email address";

  if (!form.firstName.trim()) errors.firstName = "First name is required";
  else if (form.firstName.trim().length < 2) errors.firstName = "At least 2 characters";

  if (!form.lastName.trim()) errors.lastName = "Last name is required";
  else if (form.lastName.trim().length < 2) errors.lastName = "At least 2 characters";

  if (!form.password) errors.password = "Password is required";
  else if (passwordChecks(form.password).some((c) => !c.ok)) errors.password = "Password doesn't meet all the rules below";

  if (!form.confirmPassword) errors.confirmPassword = "Confirm your password";
  else if (form.password !== form.confirmPassword) errors.confirmPassword = "Passwords don't match";

  if (!form.agreeToTerms) errors.agreeToTerms = "You need to accept the terms to continue";
  return errors;
}

function Field({ id, label, error, children }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      {children}
      {error && <span id={`${id}-error`} className="field-error">{error}</span>}
    </div>
  );
}

function Register() {
  const [form, setForm] = useState({
    username: "", email: "", firstName: "", lastName: "", password: "", confirmPassword: "", agreeToTerms: false,
  });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [generalError, setGeneralError] = useState("");
  const [created, setCreated] = useState(null); // the new account, once it exists

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const inputProps = (name) => ({
    id: `reg-${name}`,
    name,
    value: form[name],
    onChange: handleChange,
    className: `input-field${errors[name] ? " invalid" : ""}`,
    "aria-invalid": Boolean(errors[name]),
    "aria-describedby": errors[name] ? `reg-${name}-error` : undefined,
  });

  const handleRegister = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length) return;

    setLoading(true);
    setGeneralError("");
    try {
      const response = await api.post("/auth/register", form);
      setCreated(response.data);
    } catch (error) {
      if (error.response?.data?.errors) setErrors(error.response.data.errors);
      setGeneralError(errorMessage(error, "Registration failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  const checks = passwordChecks(form.password);
  const passed = checks.filter((c) => c.ok).length;
  const strength = passed <= 2 ? { label: "Weak", tone: "bad" } : passed <= 4 ? { label: "Fair", tone: "warn" } : { label: "Strong", tone: "" };

  if (created) {
    const sent = created.verificationEmailSent !== false;
    return (
      <AuthLayout>
        <div className="auth-card" style={{ textAlign: "center" }}>
          <div role="status">
            <div className={`status-icon ${sent ? "good" : "bad"}`}><Icon name={sent ? "check" : "close"} size={30} strokeWidth={2.5} /></div>
            <h1>{sent ? "Check your email" : "Account created, email not sent"}</h1>
            <p className="lead" style={{ overflowWrap: "anywhere" }}>
              {sent
                ? <>We sent a link to <strong>{created.email}</strong>. Open it within 24 hours to finish. If you don't see it, look in your spam folder.</>
                : <>Your account is ready, but we couldn't send the verification email to <strong>{created.email}</strong>. Try sending it again.</>}
            </p>
          </div>
          <ResendVerification email={created.email} className={sent ? "btn-secondary" : "btn-primary"} />
          <p className="auth-foot">Already verified? <Link to="/" className="link-btn">Sign in</Link></p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout tagline="Create your account and start tracking" wide>
      <div className="auth-card">
        <h1>Create account</h1>
        <p className="lead">It takes less than a minute.</p>

        {generalError && <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>{generalError}</div>}

        <form onSubmit={handleRegister} className="form-stack" noValidate>
          <div className="form-row">
            <Field id="reg-firstName" label="First name" error={errors.firstName}>
              <input {...inputProps("firstName")} autoComplete="given-name" />
            </Field>
            <Field id="reg-lastName" label="Last name" error={errors.lastName}>
              <input {...inputProps("lastName")} autoComplete="family-name" />
            </Field>
          </div>

          <Field id="reg-username" label="Username" error={errors.username}>
            <input {...inputProps("username")} autoComplete="username" placeholder="3–20 letters, numbers or _" />
          </Field>

          <Field id="reg-email" label="Email" error={errors.email}>
            <input {...inputProps("email")} type="email" autoComplete="email" placeholder="you@example.com" />
          </Field>

          <Field id="reg-password" label="Password" error={errors.password}>
            <input {...inputProps("password")} type="password" autoComplete="new-password" />
            {form.password && (
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
                  <div className={`meter ${strength.tone}`} style={{ flex: 1, height: 6 }} aria-hidden="true">
                    <div style={{ width: `${passed * 20}%` }} />
                  </div>
                  <span className="field-hint">{strength.label}</span>
                </div>
                <ul className="check-list" style={{ listStyle: "none", padding: 0, margin: "8px 0 0" }}>
                  {checks.map((c) => (
                    <li key={c.label} className={c.ok ? "ok" : ""} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <Icon name={c.ok ? "check" : "close"} size={12} strokeWidth={3} />
                      {c.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Field>

          <Field id="reg-confirmPassword" label="Confirm password" error={errors.confirmPassword}>
            <input {...inputProps("confirmPassword")} type="password" autoComplete="new-password" />
          </Field>

          <div>
            <label style={{ display: "flex", alignItems: "flex-start", gap: 10, fontSize: 13, color: "var(--text-soft)", cursor: "pointer" }}>
              <input
                type="checkbox"
                name="agreeToTerms"
                checked={form.agreeToTerms}
                onChange={handleChange}
                style={{ width: 18, height: 18, marginTop: 1, accentColor: "#8B7CFF" }}
                aria-describedby={errors.agreeToTerms ? "terms-error" : undefined}
              />
              I agree to the Terms &amp; Conditions and Privacy Policy
            </label>
            {errors.agreeToTerms && <span id="terms-error" className="field-error">{errors.agreeToTerms}</span>}
          </div>

          <button className="btn-primary btn-block" type="submit" disabled={loading}>
            {loading ? "Creating account…" : "Create account"}
          </button>
        </form>

        <p className="auth-foot">
          Already have an account? <Link to="/" className="link-btn">Sign in</Link>
        </p>
      </div>
    </AuthLayout>
  );
}

export default Register;
