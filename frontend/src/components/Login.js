import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api";
import AuthLayout from "./AuthLayout";
import ResendVerification from "./ResendVerification";
import { errorMessage } from "../lib/format";

function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const navigate = useNavigate();

  const handleLogin = (event) => {
    event.preventDefault();

    if (!username.trim() || !password.trim()) {
      setError("Enter your username and password.");
      return;
    }

    setLoading(true);
    setError("");
    setUnverifiedEmail("");

    api.post("/auth/login", { username: username.trim(), password })
      .then((res) => {
        const user = res.data.user;
        localStorage.setItem("token", res.data.token);
        localStorage.setItem("userId", user.id);
        localStorage.setItem("username", user.username);
        localStorage.setItem("email", user.email);
        localStorage.setItem("firstName", user.firstName);
        localStorage.setItem("lastName", user.lastName);
        navigate("/welcome");
      })
      .catch((err) => {
        setError(errorMessage(err, "Invalid username or password."));
        setUnverifiedEmail(err.response?.data?.unverifiedEmail || "");
      })
      .finally(() => setLoading(false));
  };

  const clearError = () => {
    setError("");
    setUnverifiedEmail("");
  };

  return (
    <AuthLayout tagline="Track every rupee, own your future">
      <div className="auth-card">
        <h1>Sign in</h1>
        <p className="lead">Welcome back. Enter your details to continue.</p>

        <form onSubmit={handleLogin} className="form-stack" noValidate>
          <div className="field">
            <label className="field-label" htmlFor="login-username">Username</label>
            <input
              id="login-username"
              className="input-field"
              autoComplete="username"
              placeholder="Your username"
              value={username}
              onChange={(e) => { setUsername(e.target.value); clearError(); }}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="login-password">Password</label>
            <input
              id="login-password"
              className="input-field"
              type="password"
              autoComplete="current-password"
              placeholder="Your password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); clearError(); }}
            />
          </div>

          {error && <div className="alert alert-error" role="alert">{error}</div>}

          <button className="btn-primary btn-block" type="submit" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        {unverifiedEmail && (
          <div style={{ marginTop: 12 }}>
            <ResendVerification email={unverifiedEmail} />
          </div>
        )}

        <p className="auth-foot">
          New here? <Link to="/register" className="link-btn">Create an account</Link>
        </p>
      </div>
    </AuthLayout>
  );
}

export default Login;
