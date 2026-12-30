"use client";

import { useEffect, useRef, useState } from "react";

const HANG = 11; // degrees, where the loose word comes to rest

/** The doubtful word hangs from one nail. Fixing it puts in the second nail. */
export function Loose() {
  const [fixed, setFixed] = useState(false);
  const sign = useRef<HTMLSpanElement>(null);
  const swing = useRef({ angle: HANG, speed: 0 });
  const push = useRef<(force: number) => void>(undefined);

  useEffect(() => {
    const word = sign.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rest = fixed ? 0 : HANG;
    const now = swing.current;
    let frame = 0;
    const show = () => (word.style.rotate = `${now.angle.toFixed(2)}deg`);
    if (calm) {
      now.angle = rest;
      show();
      return;
    }
    function step() {
      now.speed = (now.speed + (rest - now.angle) * (fixed ? 0.09 : 0.018)) * (fixed ? 0.76 : 0.975);
      now.angle += now.speed;
      show();
      frame = Math.abs(now.speed) > 0.01 || Math.abs(rest - now.angle) > 0.05 ? requestAnimationFrame(step) : 0;
    }
    push.current = (force) => {
      if (!fixed) now.speed = Math.max(-2.5, Math.min(2.5, now.speed + force));
      if (!frame) frame = requestAnimationFrame(step);
    };
    push.current(0);
    // It drops when it is first seen.
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      if (!fixed) now.angle = 0;
      push.current?.(0);
      seen.disconnect();
    }, { threshold: 1 });
    seen.observe(word);
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
    };
  }, [fixed]);

  return (
    <section className="loose" aria-labelledby="loose-title">
      <div className="wrap">
        <h2 id="loose-title">A doubtful word hangs loose</h2>
        <p className="lead">
          You should not have to hear a word to know it may be wrong. When the computer is unsure, the
          app marks it. You, a classmate or your teacher can put it right.
        </p>
        <p className="wall" lang="bn" data-fixed={fixed || undefined}>
          আজ আমরা Database{" "}
          <span
            ref={sign}
            className="sign"
            onPointerMove={(e) => push.current?.(e.movementY * 0.06 - e.movementX * 0.03)}
          >
            {fixed ? "Normalization" : "normal station"}
          </span>{" "}
          <span>নিয়ে আলোচনা করব।</span>
        </p>
        <div className="fix">
          {fixed ? (
            <>
              <p role="status">
                Fixed. <span className="kept">First version: “normal station”.</span> It is always
                kept.
              </p>
              <button type="button" className="big" onClick={() => setFixed(false)}>
                Undo
              </button>
            </>
          ) : (
            <>
              <p>
                Did the teacher say <strong>Normalization</strong>?
              </p>
              <button type="button" className="primary big" onClick={() => setFixed(true)}>
                Yes, fix it
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
