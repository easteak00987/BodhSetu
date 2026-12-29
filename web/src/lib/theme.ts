import { useSyncExternalStore } from "react";

const KEY = "theme";
const listeners = new Set<() => void>();

export function isDark(): boolean {
  const chosen = document.documentElement.dataset.theme;
  return chosen ? chosen === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
}

function subscribe(tell: () => void) {
  const system = matchMedia("(prefers-color-scheme: dark)");
  listeners.add(tell);
  system.addEventListener("change", tell);
  return () => {
    listeners.delete(tell);
    system.removeEventListener("change", tell);
  };
}

export const useDark = () => useSyncExternalStore(subscribe, isDark, () => false);
export const onThemeChange = subscribe;

/** The new theme spreads out from the point that was pressed. */
export function switchTheme(x: number, y: number) {
  const apply = () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {}
    listeners.forEach((tell) => tell());
  };
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches)
    return apply();
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(apply).ready.then(
    () =>
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: 520,
          easing: "cubic-bezier(0.65, 0, 0.2, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      ),
    () => {},
  );
}
