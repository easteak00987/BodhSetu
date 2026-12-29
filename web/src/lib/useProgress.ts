import { type RefObject, useEffect } from "react";

/** Puts the scroll position inside a tall section, 0 to 1, into the CSS variable --p. */
export function useProgress(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const section = ref.current;
    if (!section) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let value = calm ? 1 : 0;
    let frame = 0;
    section.style.setProperty("--p", String(value));
    if (calm) return;
    function step() {
      const box = section!.getBoundingClientRect();
      const goal = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height - innerHeight)));
      value += (goal - value) * 0.16;
      if (Math.abs(goal - value) < 0.0005) value = goal;
      section!.style.setProperty("--p", value.toFixed(4));
      frame = value === goal ? 0 : requestAnimationFrame(step);
    }
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(step);
    };
    wake();
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", wake);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", wake);
      removeEventListener("resize", wake);
    };
  }, [ref]);
}
