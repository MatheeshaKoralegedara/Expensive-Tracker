import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api from "../api";
import AuthLayout from "./AuthLayout";
import Icon from "./Icon";
import { errorMessage } from "../lib/format";

function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState("verifying"); // verifying | success | error
  const [message, setMessage] = useState("");
  const started = useRef(false);

  useEffect(() => {
    // Verify once, even under React StrictMode's double effect run.
    if (started.current) return undefined;
    started.current = true;

    const token = searchParams.get("token");
    if (!token) {
      setStatus("error");
      setMessage("This link is missing its verification code.");
      return undefined;
    }

    let timer;
    api.post("/auth/verify-email", null, { params: { token } })
      .then((res) => {
        setStatus("success");
        setMessage(res.data.message || "Your email is verified.");
        timer = setTimeout(() => navigate("/"), 3000);
      })
      .catch((err) => {
        setStatus("error");
        setMessage(errorMessage(err, "The link may have expired or already been used."));
      });
    return () => clearTimeout(timer);
  }, [searchParams, navigate]);

  return (
    <AuthLayout>
      <div className="auth-card" style={{ textAlign: "center" }} role="status" aria-live="polite">
        {status === "verifying" && (
          <>
            <div className="status-icon busy"><Icon name="loader" size={28} className="spin" /></div>
            <h1>Verifying your email</h1>
            <p className="lead" style={{ margin: 0 }}>This only takes a moment.</p>
          </>
        )}
        {status === "success" && (
          <>
            <div className="status-icon good"><Icon name="check" size={30} strokeWidth={2.5} /></div>
            <h1>Email verified</h1>
            <p className="lead">{message} Taking you to sign in…</p>
            <Link to="/" className="btn-primary btn-block">Sign in now</Link>
          </>
        )}
        {status === "error" && (
          <>
            <div className="status-icon bad"><Icon name="close" size={30} strokeWidth={2.5} /></div>
            <h1>Couldn't verify</h1>
            <p className="lead">{message}</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Link to="/" className="btn-primary btn-block">Go to sign in</Link>
              <Link to="/register" className="btn-secondary btn-block">Create a new account</Link>
            </div>
          </>
        )}
      </div>
    </AuthLayout>
  );
}

export default VerifyEmail;
