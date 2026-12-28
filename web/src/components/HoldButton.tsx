"use client";

import { useRef, useState } from "react";

/** Hold with a pointer to confirm. A keyboard or screen reader confirms with one press. */
export function HoldButton({ children, onConfirm }: { children: string; onConfirm: () => void }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  function stop() {
    clearTimeout(timer.current);
    setHolding(false);
  }

  return (
    <button
      type="button"
      className="danger hold"
      data-holding={holding || undefined}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        setHolding(true);
        timer.current = setTimeout(() => {
          setHolding(false);
          onConfirm();
        }, 900);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => e.detail === 0 && onConfirm()}
    >
      {children}
    </button>
  );
}
