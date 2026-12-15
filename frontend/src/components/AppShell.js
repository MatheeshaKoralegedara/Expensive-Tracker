import React from "react";
import Sidebar from "./Sidebar";
import Footer from "./Footer";
import { BottomNav, MobileHeader } from "./MobileNav";
import { QuickAddProvider } from "./QuickAdd";

function AppShell({ children }) {
  return (
    <QuickAddProvider>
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
    </QuickAddProvider>
  );
}

export default AppShell;
