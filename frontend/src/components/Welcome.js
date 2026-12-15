import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "./AuthLayout";
import { currentUser } from "./Sidebar";

const DURATION_MS = 1800;

function Welcome() {
  const navigate = useNavigate();
  const [progress, setProgress] = useState(0);
  const { displayName } = currentUser();

  useEffect(() => {
    const started = Date.now();
    const interval = setInterval(() => {
      const value = Math.min(100, ((Date.now() - started) / DURATION_MS) * 100);
      setProgress(value);
      if (value >= 100) {
        clearInterval(interval);
        navigate("/dashboard");
      }
    }, 50);
    return () => clearInterval(interval);
  }, [navigate]);

  return (
    <AuthLayout>
      <div className="auth-card" style={{ textAlign: "center" }}>
        <h1>Welcome back, {displayName}</h1>
        <p className="lead">Getting your dashboard ready…</p>
        <div className="meter" role="progressbar" aria-label="Loading dashboard" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
          <div style={{ width: `${progress}%`, transition: "none" }} />
        </div>
        <p className="auth-foot" style={{ marginTop: 16 }}>
          <Link to="/dashboard" className="link-btn">Skip</Link>
        </p>
      </div>
    </AuthLayout>
  );
}

export default Welcome;
