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

/** A sound wave rises from the button that was pressed, and its bars grow until they are the new theme. */
export function switchTheme(x: number) {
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
  const tips = document.createElement("div");
  tips.className = "tips";
  const change = document.startViewTransition(() => {
    apply();
    document.body.append(tips);
  });
  change.ready.then(
    () => {
      const frames = Array.from({ length: 41 }, (_, i) => voice(i / 40, x));
      const root = document.documentElement;
      const play = (part: 0 | 1, pseudoElement: string) =>
        root.animate({ clipPath: frames.map((f) => f[part]) }, { duration: 950, pseudoElement });
      play(0, "::view-transition-new(root)");
      play(1, "::view-transition-group(tips)");
    },
    () => {},
  );
  change.finished.finally(() => tips.remove());
}

const part = (value: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** One moment of the wave, `t` from 0 to 1: the shape of the bars, and of their orange tips. */
function voice(t: number, x: number): [string, string] {
  const count = Math.max(10, Math.round(innerWidth / 44));
  const step = innerWidth / count;
  const far = Math.max(x, innerWidth - x);
  let bars = "";
  let tips = "";
  for (let i = 0; i < count; i++) {
    const middle = (i + 0.5) * step;
    const own = t * 1.4 - (0.4 * Math.abs(middle - x)) / far; // bars near the button go first
    const loud = 0.12 + 0.4 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6));
    const speak = part(own, 0, 0.45);
    const open = part(own, 0.4, 1);
    const tall = innerHeight * (speak * loud * (1 - open) + open * 1.15);
    const wide = speak && step * (0.42 + 0.6 * open);
    const top = innerHeight / 2 - tall / 2;
    bars += pill(middle, top, wide, tall);
    const tip = Math.min(tall / 2, wide * 0.7);
    tips += pill(middle, top - 1, wide, tip) + pill(middle, top + tall - tip + 1, wide, tip);
  }
  return [`path("${bars}")`, `path("${tips}")`];
}

function pill(middle: number, top: number, wide: number, tall: number) {
  const r = Math.min(wide, tall) / 2;
  const [w, h, c] = [wide - 2 * r, tall - 2 * r, r].map((n) => n.toFixed(1));
  const arc = (dx: string, dy: string) => `a${c} ${c} 0 0 1 ${dx} ${dy}`;
  return (
    `M${(middle - wide / 2 + r).toFixed(1)} ${top.toFixed(1)}h${w}${arc(c, c)}v${h}${arc(`-${c}`, c)}` +
    `h-${w}${arc(`-${c}`, `-${c}`)}v-${h}${arc(c, `-${c}`)}z`
  );
}
