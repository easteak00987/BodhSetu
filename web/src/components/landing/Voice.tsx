"use client";

import { useEffect, useRef } from "react";

/**
 * Text whose letters are as tall as the voice is loud. They lie flat like silence, stand up as the
 * line is scrolled into view, and stretch near the pointer.
 * `|` marks where a Bangla word can be split without breaking a letter.
 */
export function Voice({ line, seed = 0 }: { line: string; seed?: number }) {
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const letters = [...box.current!.querySelectorAll<HTMLElement>("i")];
    const state = letters.map(() => ({ tall: 0.05, speed: 0 }));
    const rest = letters.map((e) => Number(e.dataset.loud));
    let pointer: { x: number; y: number } | undefined;
    let frame = 0;

    function step() {
      const area = box.current!.getBoundingClientRect();
      const boxes = letters.map((e) => ({ x: e.offsetLeft + e.offsetWidth / 2, y: e.offsetTop + e.offsetHeight / 2 }));
      const come = Math.min(1, Math.max(0, (innerHeight * 0.92 - area.top) / (innerHeight * 0.42)));
      let moving = false;
      letters.forEach((letter, i) => {
        const risen = Math.min(1, Math.max(0, come * (letters.length + 5) - i));
        let goal = 0.05 + risen * (rest[i] - 0.05);
        if (pointer && risen === 1) {
          const far = Math.hypot(pointer.x - area.left - boxes[i].x, (pointer.y - area.top - boxes[i].y) * 0.7);
          goal += 0.95 * Math.exp(-((far / (innerWidth * 0.07)) ** 2));
        }
        const now = state[i];
        now.speed = (now.speed + (goal - now.tall) * 0.16) * 0.74;
        now.tall += now.speed;
        if (Math.abs(now.speed) > 0.001 || Math.abs(goal - now.tall) > 0.002) moving = true;
        letter.style.transform = `scaleY(${now.tall.toFixed(3)})`;
      });
      frame = moving ? requestAnimationFrame(step) : 0;
    }
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(step);
    };
    const move = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
      wake();
    };
    const leave = () => {
      pointer = undefined;
      wake();
    };
    const area = box.current!;
    wake();
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", wake);
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", wake);
      removeEventListener("resize", wake);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
    };
  }, []);

  const words = line.split(" ");
  return (
    <>
      <span className="hidden">{line.replaceAll("|", "")}</span>
      <span ref={box} className="voice" aria-hidden>
        {words.map((word, w) => (
          <b key={w}>
            {(word.includes("|") ? word.split("|") : /[a-z]/i.test(word) ? [...word] : [word]).map((letter, i) => {
              const loud = 0.85 + 0.65 * Math.abs(Math.sin((w * 5 + i) * 1.3 + seed) * Math.cos(i * 0.5 + seed));
              return (
                <i key={i} data-loud={loud.toFixed(2)} style={{ transform: `scaleY(${loud.toFixed(2)})` }}>
                  {letter}
                </i>
              );
            })}
          </b>
        ))}
      </span>
    </>
  );
}
