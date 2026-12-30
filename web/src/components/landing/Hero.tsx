"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PauseIcon } from "@phosphor-icons/react/dist/ssr/Pause";
import { PlayIcon } from "@phosphor-icons/react/dist/ssr/Play";
import Magnet from "@/components/reactbits/Magnet";

export function Hero() {
  const hero = useRef<HTMLElement>(null);
  const behind = useRef<HTMLCanvasElement>(null);
  const before = useRef<HTMLCanvasElement>(null);
  const ribbon = useRef<{ pause: (value: boolean) => void; stop: () => void }>(undefined);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let gone = false;
    import("./ribbon")
      .then(({ startRibbon }) =>
        gone
          ? undefined
          : startRibbon(behind.current!, before.current!, hero.current!, () => setReady(true)),
      )
      .then((made) => {
        if (gone) made?.stop();
        else ribbon.current = made;
      })
      .catch(() => {}); // without WebGL the title stands alone
    return () => {
      gone = true;
      ribbon.current?.stop();
    };
  }, []);

  return (
    <section ref={hero} className="hero" aria-labelledby="hero-title" data-ready={ready || undefined}>
      <div className="stage">
        <canvas
          ref={behind}
          role="img"
          aria-label="A wide ribbon. One side shows a sound wave. The ribbon turns over, and the other side shows the words of a Bangla and English lecture."
        />
        <h1 id="hero-title">
          <span>Sound has a</span> <span>readable side.</span>
        </h1>
        <canvas ref={before} aria-hidden />
        <div className="hero-foot">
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
            {ready && (
              <button
                type="button"
                className="still"
                aria-label={paused ? "Play the animation" : "Pause the animation"}
                onClick={() => {
                  ribbon.current?.pause(!paused);
                  setPaused(!paused);
                }}
              >
                {paused ? <PlayIcon aria-hidden weight="fill" /> : <PauseIcon aria-hidden weight="fill" />}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
