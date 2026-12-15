import React, { useState } from "react";
import api from "../api";
import { errorMessage } from "../lib/format";

/** Asks for another verification email, for the address the user types. */
function ResendVerification() {
  const [typed, setTyped] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null); // { ok, text }

  const send = async (event) => {
    event.preventDefault();
    const email = typed.trim();
    if (!/^\S+@\S+$/.test(email)) {
      setResult({ ok: false, text: "Enter the email you signed up with." });
      return;
    }
    setSending(true);
    setResult(null);
    try {
      const res = await api.post("/auth/resend-verification", { email });
      setResult({ ok: true, text: res.data.message });
    } catch (err) {
      setResult({ ok: false, text: errorMessage(err, "We couldn't send the email. Please try again.") });
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={send} className="form-stack" style={{ gap: 10, textAlign: "left" }} noValidate>
      <div className="field">
        <label className="field-label" htmlFor="resend-email">Email you signed up with</label>
        <input
          id="resend-email"
          type="email"
          className="input-field"
          autoComplete="email"
          placeholder="you@example.com"
          value={typed}
          onChange={(e) => { setTyped(e.target.value); setResult(null); }}
        />
      </div>
      {result && (
        <div className={`alert ${result.ok ? "alert-success" : "alert-error"}`} role={result.ok ? "status" : "alert"} style={{ overflowWrap: "anywhere" }}>
          {result.text}
        </div>
      )}
      {!result?.ok && (
        <button className="btn-primary btn-block" type="submit" disabled={sending}>
          {sending ? "Sending…" : "Resend verification email"}
        </button>
      )}
    </form>
  );
}

export default ResendVerification;
