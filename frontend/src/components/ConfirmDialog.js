import React from "react";
import { useDialog } from "../lib/useDialog";

/** Small modal asking the user to confirm a destructive action. Esc or the backdrop cancels. */
function ConfirmDialog({ title, message, confirmLabel = "Delete", busy = false, onConfirm, onCancel }) {
  const ref = useDialog(onCancel);

  return (
    <>
      <div className="overlay" style={{ zIndex: 52 }} onClick={onCancel} />
      <div ref={ref} tabIndex={-1} className="dialog" style={{ zIndex: 53 }} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message">
        <h2 id="confirm-title" style={{ fontSize: 19 }}>{title}</h2>
        <p id="confirm-message">{message}</p>
        <div className="dialog-actions">
          <button autoFocus className="btn-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className="btn-danger" onClick={onConfirm} disabled={busy}>{busy ? "Deleting…" : confirmLabel}</button>
        </div>
      </div>
    </>
  );
}

export default ConfirmDialog;
