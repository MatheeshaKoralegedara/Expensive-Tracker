import React from "react";
import Sidebar from "./Sidebar";
import Footer from "./Footer";
import { BottomNav, MobileHeader } from "./MobileNav";

function AppShell({ children }) {
  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-content">
        <MobileHeader />
        <main className="app-main">
          {children}
        </main>
        <Footer />
      </div>
      <BottomNav />
    </div>
  );
}

export default AppShell;
