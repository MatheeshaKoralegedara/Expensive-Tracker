import React from "react";
import { Route, Routes } from "react-router-dom";

import Login from "./components/Login";
import Register from "./components/Register";
import VerifyCode from "./components/VerifyCode";
import VerifyEmail from "./components/VerifyEmail";
import Welcome from "./components/Welcome";
import Goodbye from "./components/Goodbye";
import AppShell from "./components/AppShell";
import ProtectedRoute from "./components/ProtectedRoute";
import DashboardPage from "./pages/DashboardPage";
import ExpensesPage from "./pages/ExpensesPage";
import AddExpensePage from "./pages/AddExpensePage";
import BudgetsPage from "./pages/BudgetsPage";
import GoalsPage from "./pages/GoalsPage";
import ImportPage from "./pages/ImportPage";
import RecurringPage from "./pages/RecurringPage";
import SettingsPage from "./pages/SettingsPage";
import { ToastProvider } from "./components/Toast";

function ProtectedAppPage({ children }) {
  return (
    <ProtectedRoute>
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  );
}

function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verify" element={<VerifyCode />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/goodbye" element={<Goodbye />} />
        <Route path="/dashboard" element={<ProtectedAppPage><DashboardPage /></ProtectedAppPage>} />
        <Route path="/expenses" element={<ProtectedAppPage><ExpensesPage /></ProtectedAppPage>} />
        <Route path="/add" element={<ProtectedAppPage><AddExpensePage /></ProtectedAppPage>} />
        <Route path="/budgets" element={<ProtectedAppPage><BudgetsPage /></ProtectedAppPage>} />
        <Route path="/goals" element={<ProtectedAppPage><GoalsPage /></ProtectedAppPage>} />
        <Route path="/import" element={<ProtectedAppPage><ImportPage /></ProtectedAppPage>} />
        <Route path="/recurring" element={<ProtectedAppPage><RecurringPage /></ProtectedAppPage>} />
        <Route path="/settings" element={<ProtectedAppPage><SettingsPage /></ProtectedAppPage>} />
      </Routes>
    </ToastProvider>
  );
}

export default App;
