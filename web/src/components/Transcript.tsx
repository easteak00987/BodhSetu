"use client";

import { memo, useEffect, useRef, useState } from "react";
import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr/CaretRight";
import { clock, type Segment } from "@/lib/api";

export function Transcript({
  segments,
  current,
  onJump,
}: {
  segments: Segment[];
  current: number;
  onJump?: (ms: number) => void;
}) {
  const [following, setFollowing] = useState(true);
  const list = useRef<HTMLOListElement>(null);
  const jump = useRef(onJump);
  useEffect(() => {
    jump.current = onJump;
  });

  // Scroll only the panel, never the page, and stop as soon as the student scrolls away.
  useEffect(() => {
    const panel = list.current;
    const row = panel?.children[current] as HTMLElement | undefined;
    if (!following || !panel || !row) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.scrollTo({
      top: row.offsetTop - panel.clientHeight / 3,
      behavior: calm ? "auto" : "smooth",
    });
  }, [current, following]);

  const letGo = () => setFollowing(false);

  return (
    <section className="transcript" aria-labelledby="transcript-title">
      <div className="heading">
        <h2 id="transcript-title">Transcript</h2>
        {onJump && !following && (
          <button onClick={() => setFollowing(true)}>Follow the lecture</button>
        )}
      </div>
      <ol
        ref={list}
        tabIndex={0}
        aria-label="Transcript lines"
        onWheel={letGo}
        onTouchMove={letGo}
        onKeyDown={(e) =>
          ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(e.key) && letGo()
        }
      >
        {segments.map((segment, i) => (
          <Line
            key={segment.id}
            segment={segment}
            active={i === current}
            jump={onJump && jump}
          />
        ))}
      </ol>
    </section>
  );
}

const Line = memo(function Line({
  segment,
  active,
  jump,
}: {
  segment: Segment;
  active: boolean;
  jump?: React.RefObject<((ms: number) => void) | undefined>;
}) {
  const inside = (
    <>
      <span className="time">
        {active && <CaretRightIcon aria-hidden weight="fill" />}
        {clock(segment.start_ms)}
      </span>
      <span>{segment.text}</span>
    </>
  );
  return (
    <li aria-current={active || undefined}>
      {jump ? (
        <button onClick={() => jump.current?.(segment.start_ms)}>{inside}</button>
      ) : (
        <div>{inside}</div>
      )}
    </li>
  );
});
