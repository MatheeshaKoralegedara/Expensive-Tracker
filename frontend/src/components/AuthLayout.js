import React from "react";
import spendwiseLogo from "../assets/spendwise-logo.png";
import Footer from "./Footer";

/** Centered logo + card used by sign in, register, verify, welcome and goodbye. */
function AuthLayout({ tagline, wide = false, children }) {
  return (
    <div className="auth-page">
      <div className={`auth-inner fade-up${wide ? " wide" : ""}`}>
        <div className="auth-brand">
          <img src={spendwiseLogo} alt="SpendWise" />
          {tagline && <p>{tagline}</p>}
        </div>
        {children}
      </div>
      <Footer />
    </div>
  );
}

export default AuthLayout;
