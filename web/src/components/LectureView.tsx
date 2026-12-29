"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { WarningIcon } from "@phosphor-icons/react/dist/ssr/Warning";
import { API, type LectureDetail, send, useLive } from "@/lib/api";
import { AgainDialog } from "./AgainDialog";
import { ShareDialog } from "./ShareDialog";
import { SuggestButton } from "./SuggestButton";
import { Player, type PlayerHandle } from "./Player";
import { LectureProgress } from "./Progress";
import { Transcript } from "./Transcript";

const working = (lecture: LectureDetail) => lecture.status === "processing";

export function LectureView({ id }: { id: string }) {
  const { data, error, reload } = useLive<LectureDetail>(`/lectures/${id}`, working);
  const [cue, setCue] = useState(-1);
  const [problem, setProblem] = useState<string>();
  const [dialog, setDialog] = useState<"share" | "again">();
  const player = useRef<PlayerHandle>(null);

  useEffect(() => {
    if (data) document.title = `${data.title} - BodhSetu`;
  }, [data]);

  if (!data)
    return error ? (
      <div className="empty">
        <h1>This lecture cannot be shown</h1>
        <p role="alert">{error}</p>
        <Link href="/library">Go to your lectures</Link>
      </div>
    ) : (
      <div className="skeleton player-shape" aria-hidden>
        <i />
      </div>
    );

  const { segments, cues } = data;
  const url = `${API}/api/lectures/${id}`;

  return (
    <>
      <Link className="back" href="/library">
        All lectures
      </Link>
      <div className="heading">
        <div>
          <h1>{data.title}</h1>
          {data.course && <p className="hint">{data.course}</p>}
        </div>
        {cues.length > 0 && (
          <p className="row">
            <a className="button" href={`${url}/captions.srt`}>
              Download SRT
            </a>
            <a className="button" href={`${url}/captions.vtt`}>
              Download VTT
            </a>
            <button onClick={() => setDialog("share")}>Ask someone to check</button>
            {data.status === "ready" && data.has_media && (
              <button onClick={() => setDialog("again")}>Transcribe again</button>
            )}
          </p>
        )}
      </div>

      <div role="status">
        {data.status === "processing" && (
          <p className="hint">
            {segments.length
              ? "New captions are being made. You can keep using these until they are ready."
              : "Captions are being made. This page updates by itself."}
          </p>
        )}
        {data.status === "ready" && !segments.length && (
          <p className="notice">
            <WarningIcon aria-hidden /> No speech was found in this lecture, so there are no
            captions. The recording may be too quiet.
          </p>
        )}
      </div>
      {data.status === "processing" && <LectureProgress lecture={data} />}
      {data.status === "failed" && (
        <div className="notice" role="alert">
          <WarningIcon aria-hidden />
          <div>
            <strong>Captions could not be made.</strong> {problem ?? data.error} Your file is still
            saved.
            <button
              onClick={() =>
                send(`/lectures/${id}/retry`, "POST")
                  .then(() => setProblem(undefined))
                  .catch((e: Error) => setProblem(e.message))
                  .finally(reload)
              }
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {data.status === "ready" && data.error && (
        <p className="notice">
          <WarningIcon aria-hidden /> New captions could not be made, so these are the earlier ones.{" "}
          {data.error}
        </p>
      )}

      {(data.status === "ready" || segments.length > 0) && (
        <div className="lecture-page" data-solo={!data.has_media || !segments.length || undefined}>
          {data.has_media && (
            <Player
              ref={player}
              src={`${url}/media`}
              title={data.title}
              hasVideo={data.has_video}
              segments={segments}
              cues={cues}
              cue={cue}
              onCue={setCue}
            />
          )}
          {segments.length > 0 && (
            <Transcript
              path={`/lectures/${id}`}
              owner
              onChange={reload}
              tools={
                (data.can_suggest || segments.some((s) => s.suggestion)) && (
                  <SuggestButton id={id} more={data.can_suggest} onDone={reload} />
                )
              }
              segments={segments}
              current={cues[cue]?.segment ?? -1}
              onJump={data.has_media ? (ms) => player.current?.jump(ms) : undefined}
            />
          )}
          {segments.length > 0 && (
            <details className="about-captions">
              <summary>About these captions</summary>
              <p>
                A computer made these captions, and some words may be wrong. Check important facts
                with your teacher or classmates.
              </p>
              <p>
                {data.has_confidence
                  ? "A dotted line means the computer was not sure of a word. A word without one can still be wrong. When a line is corrected, its first version is kept in its history."
                  : "The caption service did not say how sure it was, so unsure words cannot be marked here."}
              </p>
              <p>
                Times come from the pauses in the speech. When one stretch of speech needs several
                captions, they share its time by length, so a caption can be slightly early or late.
              </p>
              <p>
                Made by {data.provider === "openai" ? "OpenAI" : data.provider} ({data.model}).
              </p>
            </details>
          )}
        </div>
      )}
      {dialog === "share" && <ShareDialog id={id} onClose={() => setDialog(undefined)} />}
      {dialog === "again" && (
        <AgainDialog
          id={id}
          course={data.course}
          onClose={(started) => {
            setDialog(undefined);
            if (started) reload();
          }}
        />
      )}
    </>
  );
}
