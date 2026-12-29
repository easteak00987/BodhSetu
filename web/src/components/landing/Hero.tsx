"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Magnet from "@/components/reactbits/Magnet";

export function Hero() {
  const track = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let gone = false;
    let stop: (() => void) | undefined;
    import("./scene")
      .then(({ startBridge }) =>
        gone ? undefined : startBridge(canvas.current!, track.current!, () => setReady(true)),
      )
      .then((end) => (gone ? end?.() : (stop = end)));
    return () => {
      gone = true;
      stop?.();
    };
  }, []);

  return (
    <section ref={track} className="hero" aria-labelledby="hero-title">
      <div className="stage">
        <canvas
          ref={canvas}
          data-ready={ready || undefined}
          role="img"
          aria-label="A bridge over a river. On its left side the cables move like a sound wave. On its right side they are still, and the words of a Bangla and English caption cross the bridge."
        />
        <div className="hero-text">
          <h1 id="hero-title">
            <span>Lectures</span> <span>you can read.</span>
          </h1>
          <p>
            BodhSetu turns a lecture recording into large, timed captions, for Deaf and
            hard-of-hearing students whose teachers mix Bangla and English.
          </p>
          <div className="row">
            <Magnet padding={40} maxOffset={6}>
              <Link href="/library" className="button primary big">
                Add a lecture
              </Link>
            </Magnet>
            <a href="#how" className="button big quiet">
              How it works
            </a>
          </div>
        </div>
        <p className="hero-after" lang="bn">
          এক পাশে শব্দ, <span>অন্য পাশে বোঝা।</span>
        </p>
      </div>
    </section>
  );
}
