"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check";
import { upload } from "@/lib/api";

const ACCEPT = ".mp4,.mkv,.webm,.mp3,.m4a,.wav";

const BARS = Array.from({ length: 72 }, (_, i) =>
  Math.round(14 + 86 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.23 + 0.6))),
);

export function UploadForm({ courses, onDone }: { courses: string[]; onDone: () => void }) {
  const [file, setFile] = useState<File>();
  const [title, setTitle] = useState("");
  const [part, setPart] = useState<number>();
  const [error, setError] = useState<string>();
  const [over, setOver] = useState(false);
  const [added, setAdded] = useState<string>();
  const running = useRef<ReturnType<typeof upload>>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const busy = part !== undefined;

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  function choose(next: File | undefined) {
    if (!next || busy) return;
    setFile(next);
    setTitle(next.name.replace(/\.[^.]+$/, "").slice(0, 200));
    setError(undefined);
    setAdded(undefined);
  }

  function clear() {
    setFile(undefined);
    if (input.current) input.current.value = "";
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    const form = new FormData(event.currentTarget);
    setPart(0);
    setError(undefined);
    running.current = upload(
      file,
      {
        title,
        course: String(form.get("course")),
        keep_media: String(form.get("keep") === "yes"),
      },
      setPart,
    );
    try {
      const lecture = await running.current.done;
      setAdded(lecture.title);
      clear();
      onDone();
    } catch (problem) {
      if ((problem as Error).name !== "AbortError") setError((problem as Error).message);
    }
    setPart(undefined);
  }

  return (
    <form className="upload" onSubmit={submit}>
      <div
        className="drop"
        data-over={over || undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (busy || !e.dataTransfer.files.length) return;
          if (input.current) input.current.files = e.dataTransfer.files; // shows the name
          choose(e.dataTransfer.files[0]);
        }}
      >
        {/* The sound wave fills with colour as the file goes up. */}
        <div className="wave" aria-hidden data-busy={busy || undefined}>
          {BARS.map((height, i) => (
            <i
              key={i}
              data-full={(busy && i / BARS.length < part) || undefined}
              style={{ "--h": `${height}%`, "--i": i } as React.CSSProperties}
            />
          ))}
        </div>
        <label htmlFor="file">Lecture file</label>
        <input
          ref={input}
          id="file"
          type="file"
          accept={ACCEPT}
          disabled={busy}
          aria-describedby="file-help"
          onChange={(e) => choose(e.target.files?.[0])}
        />
        <p id="file-help" className="hint">
          MP4, MKV, WebM, MP3, M4A or WAV. You can also drop a file here.
        </p>
      </div>

      {file && (
        <>
          <div className="fields">
            <div>
              <label htmlFor="title">Title</label>
              <input
                id="title"
                value={title}
                required
                maxLength={200}
                disabled={busy}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="course">Course (optional)</label>
              <input id="course" name="course" list="courses" maxLength={100} readOnly={busy} />
              <datalist id="courses">
                {courses.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          </div>
          <fieldset>
            <legend>After the captions are made</legend>
            <label>
              <input type="radio" name="keep" value="yes" defaultChecked /> Keep the video or sound
            </label>
            <label>
              <input type="radio" name="keep" value="no" /> Keep only the transcript, and delete the
              file
            </label>
          </fieldset>
          <p className="hint">The sound is sent to OpenAI to make the captions.</p>
          <div className="row">
            <button
              className="primary filling"
              disabled={busy}
              style={{ "--part": part ?? 0 } as React.CSSProperties}
            >
              {!busy
                ? "Make captions"
                : part < 1
                  ? `Uploading ${Math.round(part * 100)}%`
                  : "Checking the file"}
            </button>
            <button type="button" onClick={() => (busy ? running.current?.cancel() : clear())}>
              Cancel
            </button>
          </div>
        </>
      )}
      <p role="alert" className="error">
        {error}
      </p>
      <p role="status" className="hint">
        {added && (
          <>
            <CheckIcon aria-hidden weight="bold" className="draw" /> “{added}” was added. You can
            close this page while captions are made.
          </>
        )}
      </p>
    </form>
  );
}
