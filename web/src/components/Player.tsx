"use client";

import { type Ref, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { CornersOutIcon } from "@phosphor-icons/react/dist/ssr/CornersOut";
import { PauseIcon } from "@phosphor-icons/react/dist/ssr/Pause";
import { PlayIcon } from "@phosphor-icons/react/dist/ssr/Play";
import { SpeakerHighIcon } from "@phosphor-icons/react/dist/ssr/SpeakerHigh";
import { SpeakerSlashIcon } from "@phosphor-icons/react/dist/ssr/SpeakerSlash";
import { clock, type Cue, type Segment } from "@/lib/api";
import {
  changeCaptions,
  COLOURS,
  SIZES,
  SPACING,
  useCaptionSettings,
} from "@/lib/captionSettings";
import { Pills } from "./Pills";
import { Words } from "./Words";

export type PlayerHandle = { jump: (ms: number) => void };

const THUMB = 16; // width of the round handle, which never leaves the bar
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function cueAt(cues: Cue[], ms: number): number {
  return cues.findIndex((cue) => cue.start_ms <= ms && ms < cue.end_ms);
}

export function Player({
  ref,
  src,
  title,
  hasVideo,
  segments,
  cues,
  cue,
  onCue,
}: {
  ref: Ref<PlayerHandle>;
  src: string;
  title: string;
  hasVideo: boolean;
  segments: Segment[];
  cues: Cue[];
  cue: number;
  onCue: (index: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [failed, setFailed] = useState(false);
  const [peek, setPeek] = useState<number>();
  const captions = useCaptionSettings();

  const update = useCallback(() => {
    const element = video.current;
    if (!element) return;
    setTime(Math.floor(element.currentTime));
    onCue(cueAt(cues, element.currentTime * 1000));
  }, [cues, onCue]);

  // The browser's own time event comes only four times a second, too slow for tight sync.
  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() {
      update();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, update]);

  const seek = useCallback(
    (seconds: number) => {
      const element = video.current;
      if (!element) return;
      element.currentTime = Math.max(0, Math.min(seconds, element.duration || 0));
      update();
    },
    [update],
  );

  const toggle = useCallback(() => {
    const element = video.current;
    if (element?.paused) element.play().catch(() => {});
    else element?.pause();
  }, []);

  const changeSpeed = useCallback((next: number) => {
    if (video.current) video.current.playbackRate = next;
    setSpeed(next);
  }, []);

  function changeVolume(next: number) {
    if (video.current) video.current.volume = next;
    setVolume(next);
  }

  const fullScreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else box.current?.requestFullscreen?.().catch(() => {});
  }, []);

  useImperativeHandle(ref, () => ({ jump: (ms) => seek(ms / 1000) }), [seek]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      const target = event.target as HTMLElement;
      if (target.closest("input, select, textarea, dialog")) return;
      const onControl = target.closest("button, a, summary, [tabindex='0']");
      const now = video.current?.currentTime ?? 0;
      const step = SPEEDS.indexOf(speed);
      const actions: Record<string, () => void> = {
        k: toggle,
        ArrowLeft: () => seek(now - 5),
        ArrowRight: () => seek(now + 5),
        "<": () => changeSpeed(SPEEDS[Math.max(step - 1, 0)]),
        ">": () => changeSpeed(SPEEDS[Math.min(step + 1, SPEEDS.length - 1)]),
        c: () => changeCaptions({ show: !captions.show }),
        f: fullScreen,
      };
      if (!onControl) actions[" "] = toggle; // on a button, space presses that button
      const action = actions[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [captions.show, changeSpeed, fullScreen, seek, speed, toggle]);

  // Where each caption line starts, counted in words of its segment.
  const starts = useMemo(() => {
    let segment = -1;
    let words = 0;
    return cues.map((c) => {
      if (c.segment !== segment) [segment, words] = [c.segment, 0];
      return c.lines.map((line) => {
        const start = words;
        words += line.split(" ").length;
        return start;
      });
    });
  }, [cues]);

  const [ink, ground] = COLOURS[captions.colours];

  return (
    <section className="player" aria-label="Player">
      <div ref={box} className="screen" data-audio={!hasVideo || undefined}>
        <video
          ref={video}
          src={src}
          aria-label={title}
          playsInline
          preload="metadata"
          hidden={!hasVideo}
          onClick={toggle}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onSeeked={update}
          onLoadedMetadata={(e) => setLength(e.currentTarget.duration)}
          onError={() => setFailed(true)}
        />
        {captions.show && (
          <div
            className="captions"
            data-testid="captions"
            style={{
              color: ink,
              background: ground,
              fontSize: `calc(${SIZES[captions.size]} * var(--caption-unit))`,
              lineHeight: SPACING[captions.spacing],
            }}
          >
            {/* Always two lines high, so the page never jumps between captions. */}
            <p>
              {cues[cue]?.lines.map((line, i) => (
                <span key={i}>
                  <Words
                    text={line}
                    unsure={segments[cues[cue].segment]?.unsure ?? []}
                    from={starts[cue][i]}
                  />
                </span>
              ))}
            </p>
          </div>
        )}
        <div className="controls">
          <div className="seek">
            <input
              type="range"
              aria-label="Position in the lecture"
              aria-valuetext={`${clock(time * 1000)} of ${clock(length * 1000)}`}
              min={0}
              max={Math.floor(length) || 1}
              value={time}
              onChange={(e) => seek(Number(e.target.value))}
              onPointerMove={(e) => {
                const bar = e.currentTarget.getBoundingClientRect();
                const at = (e.clientX - bar.left - THUMB / 2) / (bar.width - THUMB);
                setPeek(Math.min(1, Math.max(0, at)));
              }}
              onPointerLeave={() => setPeek(undefined)}
              onPointerCancel={() => setPeek(undefined)}
            />
            {length > 0 &&
              segments.map(
                (s) =>
                  s.unsure.length > 0 && (
                    <i key={s.id} style={{ "--at": s.start_ms / 1000 / length } as React.CSSProperties} />
                  ),
              )}
            {peek !== undefined && length > 0 && (
              <p className="peek" aria-hidden style={{ "--at": peek } as React.CSSProperties}>
                <span className="number">{clock(peek * length * 1000)}</span>
                {cues[cueAt(cues, peek * length * 1000)]?.lines.join(" ") ?? "No speech here"}
              </p>
            )}
          </div>
          <div className="row">
            <button className="primary" onClick={toggle}>
              {playing ? (
                <PauseIcon aria-hidden weight="fill" />
              ) : (
                <PlayIcon aria-hidden weight="fill" />
              )}
              {playing ? "Pause" : "Play"}
            </button>
            <span className="number">
              {clock(time * 1000)} / {clock(length * 1000)}
            </span>
            <label className="inline">
              Speed
              <select value={speed} onChange={(e) => changeSpeed(Number(e.target.value))}>
                {SPEEDS.map((value) => (
                  <option key={value} value={value}>
                    {value}×
                  </option>
                ))}
              </select>
            </label>
            <label className="inline volume">
              {volume ? <SpeakerHighIcon aria-hidden /> : <SpeakerSlashIcon aria-hidden />}
              <span className="hidden">Volume</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                aria-valuetext={`${Math.round(volume * 100)}%`}
                onChange={(e) => changeVolume(Number(e.target.value))}
              />
            </label>
            {document.fullscreenEnabled && (
              <button onClick={fullScreen}>
                <CornersOutIcon aria-hidden /> Full screen
              </button>
            )}
          </div>
        </div>
      </div>
      {failed && (
        <p className="notice" role="alert">
          This browser cannot play the file. The transcript still works.
        </p>
      )}

      <details className="settings">
        <summary>Caption settings</summary>
        <label className="switch">
          <input
            type="checkbox"
            role="switch"
            checked={captions.show}
            onChange={(e) => changeCaptions({ show: e.target.checked })}
          />
          Show captions
        </label>
        <Pills
          name="Size"
          options={Object.keys(SIZES) as (keyof typeof SIZES)[]}
          value={captions.size}
          onChange={(size) => changeCaptions({ size })}
        />
        <Pills
          name="Colours"
          options={Object.keys(COLOURS) as (keyof typeof COLOURS)[]}
          value={captions.colours}
          onChange={(colours) => changeCaptions({ colours })}
        />
        <Pills
          name="Line spacing"
          options={Object.keys(SPACING) as (keyof typeof SPACING)[]}
          value={captions.spacing}
          onChange={(spacing) => changeCaptions({ spacing })}
        />
      </details>
      <details className="settings">
        <summary>Keyboard shortcuts</summary>
        <dl className="keys">
          <dt>Space or K</dt>
          <dd>Play or pause</dd>
          <dt>← and →</dt>
          <dd>Back or forward 5 seconds</dd>
          <dt>&lt; and &gt;</dt>
          <dd>Slower or faster</dd>
          <dt>C</dt>
          <dd>Show or hide captions</dd>
          <dt>F</dt>
          <dd>Full screen</dd>
        </dl>
      </details>
    </section>
  );
}
