import React from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import spendwiseLogo from "../assets/spendwise-logo.png";
import Icon from "./Icon";
import { useQuickAdd } from "./QuickAdd";

export const NAV_ITEMS = [
  { path: "/dashboard", icon: "dashboard", label: "Dashboard" },
  { path: "/expenses", icon: "list", label: "Expenses" },
  { path: "/budgets", icon: "wallet", label: "Budgets" },
  { path: "/recurring", icon: "repeat", label: "Recurring" },
  { path: "/goals", icon: "target", label: "Goals" },
  { path: "/settings", icon: "settings", label: "Settings" },
];

export function useSignOut() {
  const navigate = useNavigate();
  return () => {
    localStorage.clear();
    navigate("/goodbye");
  };
}

export function currentUser() {
  const username = localStorage.getItem("username") || "User";
  const firstName = localStorage.getItem("firstName");
  return {
    username,
    displayName: firstName && firstName !== "undefined" ? firstName : username,
    initial: username.charAt(0).toUpperCase(),
  };
}

function Sidebar() {
  const signOut = useSignOut();
  const user = currentUser();
  const quickAdd = useQuickAdd();

  return (
    <aside className="sidebar">
      <Link to="/dashboard" className="brand">
        <span className="brand-mark" style={{ backgroundImage: `url(${spendwiseLogo})` }} aria-hidden="true" />
        <span>SpendWise</span>
      </Link>

      <button className="btn-primary sidebar-add" onClick={quickAdd.open} aria-keyshortcuts="Control+K">
        <Icon name="plus" strokeWidth={2.5} />
        Add expense
        <kbd aria-hidden="true">Ctrl K</kbd>
      </button>

      <nav aria-label="Main" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {NAV_ITEMS.map(({ path, icon, label }) => (
          <NavLink key={path} to={path} className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}>
            <Icon name={icon} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-spacer" />

      <div className="user-chip">
        <div className="avatar" aria-hidden="true">{user.initial}</div>
        <div style={{ minWidth: 0 }}>
          <div className="name">{user.displayName}</div>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>@{user.username}</div>
        </div>
      </div>
      <button className="btn-ghost" onClick={signOut}>
        <Icon name="logout" />
        Sign out
      </button>
    </aside>
  );
}

export default Sidebar;
