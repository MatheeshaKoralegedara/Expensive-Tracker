import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import ExpenseForm from "./ExpenseForm";
import Icon from "./Icon";
import { useToast } from "./Toast";
import { useDueExpenses } from "../lib/recurring";
import { isDialogOpen, useDialog } from "../lib/useDialog";

const QuickAddContext = createContext({ open: () => {}, savedCount: 0, refresh: () => {} });

/** `open()` shows the window. `savedCount` goes up after each save, so pages know to reload; `refresh()` raises it. */
export function useQuickAdd() {
  return useContext(QuickAddContext);
}

function QuickAddDialog({ onClose, onSaved }) {
  const ref = useDialog(onClose);

  // Clicking the backdrop does not close it: that would lose what has been typed.
  return (
    <>
      <div className="overlay" />
      <div ref={ref} tabIndex={-1} className="dialog quick-add" role="dialog" aria-modal="true" aria-labelledby="quick-add-title">
        <div className="card-head" style={{ marginBottom: 4 }}>
          <h2 id="quick-add-title" className="card-title">Add expense</h2>
          <button className="btn-ghost btn-icon" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <ExpenseForm
          allowAnother
          onSaved={(_, another) => {
            onSaved();
            if (!another) onClose();
          }}
        />
      </div>
    </>
  );
}

export function QuickAddProvider({ children }) {
  const [isOpen, setIsOpen] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const refresh = useCallback(() => setSavedCount((n) => n + 1), []);
  const toast = useToast();

  useDueExpenses((added) => {
    toast.success(added === 1 ? "1 recurring expense was added" : `${added} recurring expenses were added`);
    refresh();
  });

  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!isDialogOpen()) setIsOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const value = useMemo(() => ({ open: () => setIsOpen(true), savedCount, refresh }), [savedCount, refresh]);

  return (
    <QuickAddContext.Provider value={value}>
      {children}
      {isOpen && (
        <QuickAddDialog onClose={() => setIsOpen(false)} onSaved={refresh} />
      )}
    </QuickAddContext.Provider>
  );
}
