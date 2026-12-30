"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CaretRightIcon } from "@phosphor-icons/react/dist/ssr/CaretRight";
import { PencilSimpleIcon } from "@phosphor-icons/react/dist/ssr/PencilSimple";
import { clock, type Segment } from "@/lib/api";
import { LineEditor } from "./LineEditor";
import { Words } from "./Words";

export function Transcript({
  path,
  segments,
  current,
  owner,
  tools,
  onChange,
  onJump,
}: {
  path: string;
  segments: Segment[];
  owner: boolean;
  tools?: React.ReactNode;
  onChange: () => void;
  current: number;
  onJump?: (ms: number) => void;
}) {
  const [following, setFollowing] = useState(true);
  const [editing, setEditing] = useState<string>();
  const list = useRef<HTMLOListElement>(null);
  const jump = useRef(onJump);
  useEffect(() => {
    jump.current = onJump;
  });

  // Scroll only the panel, never the page, and stop as soon as the student scrolls away.
  useEffect(() => {
    const panel = list.current;
    const row = panel?.children[current] as HTMLElement | undefined;
    if (!following || editing || !panel || !row) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel.scrollTo({
      top: row.offsetTop - panel.clientHeight / 3,
      behavior: calm ? "auto" : "smooth",
    });
  }, [current, following, editing]);

  // One highlight glides from line to line.
  useLayoutEffect(() => {
    const panel = list.current!;
    const row = panel.children[current]?.querySelector<HTMLElement>(".line");
    const place = () => {
      panel.style.setProperty("--y", `${row?.offsetTop ?? 0}px`);
      panel.style.setProperty("--h", `${row?.offsetHeight ?? 0}px`);
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(panel);
    if (row) watch.observe(row);
    return () => watch.disconnect();
  }, [current, segments, editing]);

  const letGo = () => setFollowing(false);
  const unsure = segments.filter((s) => s.unsure.length || s.suggestion);

  const edit = useCallback((id: string) => setEditing((now) => (now === id ? undefined : id)), []);

  function nextUnsure() {
    const now = segments.findIndex((s) => s.id === editing);
    const next = unsure.find((s) => segments.indexOf(s) > now) ?? unsure[0];
    setEditing(next.id);
    const row = list.current?.children[segments.indexOf(next)] as HTMLElement;
    list.current?.scrollTo({ top: row.offsetTop - 16 });
  }

  function close(id: string, changed: boolean) {
    setEditing(undefined);
    document.getElementById(`edit-${id}`)?.focus();
    if (changed) onChange();
  }

  return (
    <section className="transcript" aria-labelledby="transcript-title">
      <div className="heading">
        <h2 id="transcript-title">Transcript</h2>
        {onJump && !following && (
          <button onClick={() => setFollowing(true)}>Follow the lecture</button>
        )}
      </div>
      {(unsure.length > 0 || tools) && (
        <div className="checks">
          {unsure.length > 0 && (
            <>
              <p>
                <span className="unsure">Dotted words</span> may be wrong.{" "}
                {unsure.length === 1 ? "1 line" : `${unsure.length} lines`} to check.
              </p>
              <button onClick={nextUnsure}>Check the next one</button>
            </>
          )}
          {tools}
        </div>
      )}
      <ol
        ref={list}
        data-current={current >= 0 || undefined}
        tabIndex={0}
        aria-label="Transcript lines"
        onWheel={letGo}
        onTouchMove={letGo}
        onKeyDown={(e) =>
          e.target === e.currentTarget &&
          ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(e.key) && letGo()
        }
      >
        {segments.map((segment, i) => (
          <Line
            key={segment.id}
            segment={segment}
            active={i === current}
            jump={onJump && jump}
            open={segment.id === editing}
            onEdit={edit}
          >
            {segment.id === editing && (
              <LineEditor
                path={path}
                segment={segment}
                owner={owner}
                onDone={(changed) => close(segment.id, changed)}
              />
            )}
          </Line>
        ))}
      </ol>
    </section>
  );
}

const Line = memo(function Line({
  segment,
  active,
  jump,
  open,
  onEdit,
  children,
}: {
  segment: Segment;
  active: boolean;
  jump?: React.RefObject<((ms: number) => void) | undefined>;
  open: boolean;
  onEdit: (id: string) => void;
  children?: React.ReactNode;
}) {
  const [text, setText] = useState({ now: segment.text, before: "" });
  if (text.now !== segment.text) setText({ now: segment.text, before: text.now });
  const inside = (
    <>
      <span className="time">
        {active && <CaretRightIcon aria-hidden weight="fill" />}
        {clock(segment.start_ms)}
      </span>
      <span>
        <Words text={segment.text} unsure={segment.unsure} before={text.before} label />
        {segment.suggestion && <small>Suggestion waiting</small>}
        {segment.corrected && !segment.suggestion && <small>Corrected</small>}
      </span>
    </>
  );
  return (
    <li aria-current={active || undefined}>
      <div className="line">
        {jump ? (
          <button onClick={() => jump.current?.(segment.start_ms)}>{inside}</button>
        ) : (
          <div>{inside}</div>
        )}
        <button
          id={`edit-${segment.id}`}
          className="pencil"
          aria-label={`Correct the line at ${clock(segment.start_ms)}`}
          title="Correct this line"
          aria-expanded={open}
          onClick={() => onEdit(segment.id)}
        >
          <PencilSimpleIcon aria-hidden />
        </button>
      </div>
      {children}
    </li>
  );
});
