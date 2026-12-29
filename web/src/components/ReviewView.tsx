"use client";

import { useRef, useState } from "react";
import { API, type Review, useLive } from "@/lib/api";
import { Player, type PlayerHandle } from "./Player";
import { Transcript } from "./Transcript";

const never = () => false;
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** What a classmate or teacher sees: one lecture, and nothing else. */
export function ReviewView({ token }: { token: string }) {
  const path = `/review/${encodeURIComponent(token)}`;
  const { data, error, reload } = useLive<Review>(path, never);
  const [cue, setCue] = useState(-1);
  const player = useRef<PlayerHandle>(null);

  if (!data)
    return error ? (
      <div className="empty">
        <h1>This lecture cannot be shown</h1>
        <p role="alert">{error}</p>
      </div>
    ) : (
      <div className="skeleton player-shape" aria-hidden>
        <i />
      </div>
    );

  return (
    <>
      <div className="heading">
        <div>
          <h1>{data.title}</h1>
          {data.course && <p className="hint">{data.course}</p>}
        </div>
      </div>
      <div className="ask">
        <p>
          A student who reads captions asks you to check this lecture. A computer wrote these lines.
          Press the pencil next to a line to correct it, or to say that it is right.
        </p>
        <p className="hint">
          Your changes are saved as {data.role === "teacher" ? "a teacher" : "a classmate"}. This
          link works until {day.format(new Date(data.expires_at))}.
        </p>
      </div>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      <div
        className="lecture-page"
        data-solo={!data.has_media || !data.segments.length || undefined}
      >
        {data.has_media && (
          <Player
            ref={player}
            src={`${API}/api${path}/media`}
            title={data.title}
            hasVideo={data.has_video}
            segments={data.segments}
            cues={data.cues}
            cue={cue}
            onCue={setCue}
          />
        )}
        <Transcript
          path={path}
          owner={false}
          onChange={reload}
          segments={data.segments}
          current={data.cues[cue]?.segment ?? -1}
          onJump={data.has_media ? (ms) => player.current?.jump(ms) : undefined}
        />
      </div>
    </>
  );
}
