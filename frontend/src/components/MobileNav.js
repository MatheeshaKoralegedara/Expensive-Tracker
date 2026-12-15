import React from "react";
import { Link, NavLink } from "react-router-dom";
import spendwiseLogo from "../assets/spendwise-logo.png";
import Icon from "./Icon";
import { useQuickAdd } from "./QuickAdd";
import { currentUser, useSignOut } from "./Sidebar";

/** Top bar shown on phones instead of the sidebar. */
export function MobileHeader() {
  const signOut = useSignOut();
  const user = currentUser();

  return (
    <header className="mobile-header">
      <Link to="/dashboard" className="brand">
        <span className="brand-mark" style={{ backgroundImage: `url(${spendwiseLogo})` }} aria-hidden="true" />
        <span>SpendWise</span>
      </Link>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div className="avatar" aria-hidden="true">{user.initial}</div>
        <button className="btn-ghost btn-icon" onClick={signOut} aria-label="Sign out">
          <Icon name="logout" />
        </button>
      </div>
    </header>
  );
}

const linkClass = ({ isActive }) => `bottom-link${isActive ? " active" : ""}`;

/** Bottom navigation for phones, with the add button in the middle. */
export function BottomNav() {
  const quickAdd = useQuickAdd();

  return (
    <nav className="bottom-nav" aria-label="Main">
      <NavLink to="/dashboard" className={linkClass}><Icon name="dashboard" size={22} />Home</NavLink>
      <NavLink to="/expenses" className={linkClass}><Icon name="list" size={22} />Expenses</NavLink>
      <button className="bottom-add" onClick={quickAdd.open} aria-label="Add expense"><Icon name="plus" size={26} strokeWidth={2.5} /></button>
      <NavLink to="/budgets" className={linkClass}><Icon name="wallet" size={22} />Budgets</NavLink>
      <NavLink to="/settings" className={linkClass}><Icon name="settings" size={22} />Settings</NavLink>
    </nav>
  );
}
