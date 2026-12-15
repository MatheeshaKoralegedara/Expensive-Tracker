import React from "react";
import { Link } from "react-router-dom";
import ExpenseForm from "../components/ExpenseForm";

function AddExpensePage() {
  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 560 }}>
      <div className="page-header">
        <div>
          <h1>Add expense</h1>
          <p className="page-sub">The form stays open so you can add several in a row.</p>
        </div>
      </div>
      <section className="card" style={{ padding: 24 }}>
        <ExpenseForm />
      </section>
      <Link to="/expenses" className="link-btn">See all expenses</Link>
    </div>
  );
}

export default AddExpensePage;
