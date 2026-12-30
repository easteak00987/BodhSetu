"use client";

import { useEffect, useRef } from "react";

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const element = dialog.current;
    if (element && !element.open) {
      element.showModal();
      if (opener) {
        // It grows out of the button that opened it.
        const from = opener.getBoundingClientRect();
        const x = from.left + from.width / 2 - element.offsetLeft;
        const y = from.top + from.height / 2 - element.offsetTop;
        element.style.transformOrigin = `${x}px ${y}px`;
      }
    }
    // The title is read out first, and an Enter key held too long cannot press a button here.
    element?.querySelector("h2")?.focus();
    return () => opener?.focus();
  }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="dialog-title">
      <h2 id="dialog-title" tabIndex={-1}>{title}</h2>
      {children}
    </dialog>
  );
}
