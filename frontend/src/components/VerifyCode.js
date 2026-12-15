import React, { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import api from "../api";
import AuthLayout from "./AuthLayout";
import Icon from "./Icon";
import { errorMessage } from "../lib/format";

const LENGTH = 6;
const RESEND_WAIT = 60; // seconds, the same as the server

const secondsLeft = (sentAt) =>
  sentAt ? Math.min(RESEND_WAIT, Math.max(0, Math.ceil(RESEND_WAIT - (Date.now() - sentAt) / 1000))) : 0;

/**
 * Where a new user types the 6-digit code from the email. Sign-up and sign-in pass
 * `{ email, created, sentAt }` as router state, which survives a page refresh.
 */
function VerifyCode() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const email = state?.email;
  const sentAt = state?.sentAt;
  const notSent = Boolean(state?.created) && !sentAt;

  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [verified, setVerified] = useState(false);
  const [notice, setNotice] = useState(null); // { ok, text }
  const [, tick] = useState(0);
  const wait = secondsLeft(sentAt);
  const input = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000); // keeps the countdown moving
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!verified) return undefined;
    const timer = setTimeout(() => navigate("/"), 3000);
    return () => clearTimeout(timer);
  }, [verified, navigate]);

  if (!email) return <Navigate to="/" replace />;

  const check = async (value) => {
    if (value.length < LENGTH) {
      setNotice({ ok: false, text: "Enter all 6 digits." });
      input.current?.focus();
      return;
    }
    setChecking(true);
    setNotice(null);
    try {
      await api.post("/auth/verify-code", { email, code: value });
      setVerified(true);
    } catch (err) {
      setCode("");
      setNotice({ ok: false, text: errorMessage(err, "We couldn't check the code. Please try again.") });
      input.current?.focus();
    } finally {
      setChecking(false);
    }
  };

  const handleChange = (e) => {
    if (checking) return;
    const value = e.target.value.replace(/\D/g, "").slice(0, LENGTH);
    setCode(value);
    setNotice(null);
    if (value.length === LENGTH && value !== code) check(value);
  };

  const resend = async () => {
    setSending(true);
    setNotice(null);
    try {
      await api.post("/auth/resend-verification", { email });
      setCode("");
      setNotice({ ok: true, text: "We sent a new code. Older codes no longer work." });
      navigate("/verify", { replace: true, state: { ...state, sentAt: Date.now() } });
      input.current?.focus();
    } catch (err) {
      setNotice({ ok: false, text: errorMessage(err, "We couldn't send the email. Please try again.") });
    } finally {
      setSending(false);
    }
  };

  if (verified) {
    return (
      <AuthLayout>
        <div className="auth-card" style={{ textAlign: "center" }} role="status">
          <div className="status-icon good"><Icon name="check" size={30} strokeWidth={2.5} /></div>
          <h1>Email verified</h1>
          <p className="lead">Your account is ready. Taking you to sign in…</p>
          <Link to="/" className="btn-primary btn-block">Sign in now</Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <div className="auth-card" style={{ textAlign: "center" }}>
        <h1>{notSent ? "Account created, email not sent" : "Check your email"}</h1>
        <p className="lead" style={{ overflowWrap: "anywhere" }}>
          {notSent
            ? <>We couldn't send the code to <strong>{email}</strong>. Press "Resend code" to try again.</>
            : <>Enter the 6-digit code we sent to <strong>{email}</strong>. It works for 15 minutes. If you don't see it, look in your spam folder.</>}
        </p>

        <form onSubmit={(e) => { e.preventDefault(); if (!checking) check(code); }} className="form-stack" noValidate>
          {/* One real input lies over six drawn boxes, so paste, autofill and screen readers just work. */}
          <div className="code-input">
            <input
              ref={input}
              value={code}
              onChange={handleChange}
              onSelect={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label="6-digit code"
              aria-invalid={notice?.ok === false}
              aria-describedby={notice ? "code-notice" : undefined}
              autoFocus
            />
            {Array.from({ length: LENGTH }, (_, i) => (
              <span key={i} aria-hidden="true" className={i === Math.min(code.length, LENGTH - 1) ? "current" : ""}>{code[i] || ""}</span>
            ))}
          </div>

          {notice && (
            <div id="code-notice" className={`alert ${notice.ok ? "alert-success" : "alert-error"}`} role={notice.ok ? "status" : "alert"}>
              {notice.text}
            </div>
          )}

          <button className="btn-primary btn-block" type="submit" disabled={checking}>
            {checking ? "Checking…" : "Verify email"}
          </button>
          <button className="btn-secondary btn-block" type="button" onClick={resend} disabled={sending || wait > 0}>
            {sending ? "Sending…" : wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
          </button>
        </form>

        <p className="auth-foot">Already verified? <Link to="/" className="link-btn">Sign in</Link></p>
      </div>
    </AuthLayout>
  );
}

export default VerifyCode;
