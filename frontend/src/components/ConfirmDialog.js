import React, { useEffect, useRef } from "react";

/** Small modal asking the user to confirm a destructive action. Esc or the backdrop cancels. */
function ConfirmDialog({ title, message, confirmLabel = "Delete", busy = false, onConfirm, onCancel }) {
  const cancelRef = useRef(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onCancelRef.current(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <div className="overlay" style={{ zIndex: 52 }} onClick={onCancel} />
      <div className="dialog" style={{ zIndex: 53 }} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message">
        <h2 id="confirm-title" style={{ fontSize: 19 }}>{title}</h2>
        <p id="confirm-message">{message}</p>
        <div className="dialog-actions">
          <button ref={cancelRef} className="btn-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className="btn-danger" onClick={onConfirm} disabled={busy}>{busy ? "Deleting…" : confirmLabel}</button>
        </div>
      </div>
    </>
  );
}

export default ConfirmDialog;
