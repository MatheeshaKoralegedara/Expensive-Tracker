import { useEffect, useRef, useState } from "react";

// Open dialogs, last one on top. Only the top one reacts to the keyboard.
const openDialogs = [];

export function isDialogOpen() {
  return openDialogs.length > 0;
}

const FOCUSABLE = "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]";

/**
 * Keyboard behaviour for a modal: Esc closes it, Tab stays inside it, and focus goes
 * back to where it was afterwards. Put the returned ref on the dialog, with tabIndex={-1}.
 */
export function useDialog(onClose) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Read during the first render: by the time effects run, autoFocus has already moved focus.
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    const node = ref.current;
    openDialogs.push(node);
    if (!node.contains(document.activeElement)) node.focus();

    const onKey = (event) => {
      if (openDialogs[openDialogs.length - 1] !== node) return;
      if (event.key === "Escape") {
        onCloseRef.current();
      } else if (event.key === "Tab") {
        const items = [...node.querySelectorAll(FOCUSABLE)];
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || active === node)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      openDialogs.splice(openDialogs.indexOf(node), 1);
      opener?.focus?.();
    };
  }, [opener]);

  return ref;
}
