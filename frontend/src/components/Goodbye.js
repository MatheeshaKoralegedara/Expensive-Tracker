import React, { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "./AuthLayout";

function Goodbye() {
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => navigate("/"), 2200);
    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <AuthLayout>
      <div className="auth-card" style={{ textAlign: "center" }}>
        <h1>You're signed out</h1>
        <p className="lead">See you next time. Your data is safe.</p>
        <Link to="/" className="btn-secondary btn-block">Sign in again</Link>
      </div>
    </AuthLayout>
  );
}

export default Goodbye;
