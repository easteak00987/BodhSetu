import { useSyncExternalStore } from "react";

export const SIZES = { Small: 1.125, Medium: 1.5, Large: 2, "Extra large": 2.75 };
export const COLOURS = {
  "White on black": ["#ffffff", "#000000"],
  "Yellow on black": ["#ffe600", "#000000"],
  "Black on white": ["#000000", "#ffffff"],
  "Soft grey on dark": ["#d0d0d0", "#222222"],
} as const;
export const SPACING = { Tight: 1.35, Normal: 1.6, Wide: 2 };

export type CaptionSettings = {
  show: boolean;
  size: keyof typeof SIZES;
  colours: keyof typeof COLOURS;
  spacing: keyof typeof SPACING;
};

const DEFAULTS: CaptionSettings = {
  show: true,
  size: "Medium",
  colours: "White on black",
  spacing: "Normal",
};
const KEY = "caption-settings";
const listeners = new Set<() => void>();
let current: CaptionSettings | undefined;

function read(): CaptionSettings {
  if (current) return current;
  let saved: Partial<CaptionSettings> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {}
  current = {
    show: saved.show ?? DEFAULTS.show,
    size: saved.size && saved.size in SIZES ? saved.size : DEFAULTS.size,
    colours: saved.colours && saved.colours in COLOURS ? saved.colours : DEFAULTS.colours,
    spacing: saved.spacing && saved.spacing in SPACING ? saved.spacing : DEFAULTS.spacing,
  };
  return current;
}

export function changeCaptions(change: Partial<CaptionSettings>) {
  current = { ...read(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {}
  listeners.forEach((tell) => tell());
}

export function useCaptionSettings(): CaptionSettings {
  return useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    read,
    () => DEFAULTS,
  );
}
