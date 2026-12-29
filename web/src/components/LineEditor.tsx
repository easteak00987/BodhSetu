"use client";

import { useState } from "react";
import { type History, type Segment, send } from "@/lib/api";

const PEOPLE = { student: "You", classmate: "A classmate", teacher: "A teacher", ai: "The computer" };
const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

/** Opens under a line of the transcript. `path` is the lecture, or the review link. */
export function LineEditor({
  path,
  segment,
  owner,
  onDone,
}: {
  path: string;
  segment: Segment;
  owner: boolean;
  onDone: (changed: boolean) => void;
}) {
  const [text, setText] = useState(segment.text);
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const line = `${path}/segments/${segment.id}`;
  const words = segment.text.split(" ");
  const changed = text.trim() !== segment.text;

  async function run(action: Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await action;
      onDone(true);
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }
  const save = (value: string) => run(send(`${line}/text`, "POST", { text: value }));

  return (
    <div className="editor">
      {segment.suggestion && (
        <div className="suggestion">
          <p>
            The computer suggests: <strong>{segment.suggestion}</strong>
          </p>
          <div className="row">
            <button className="primary" disabled={busy} onClick={() => save(segment.suggestion!)}>
              Yes, use it
            </button>
            {owner && (
              <button disabled={busy} onClick={() => run(send(`${line}/undo`, "POST"))}>
                No, it is wrong
              </button>
            )}
          </div>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(text);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") onDone(false);
        }}
      >
        <label htmlFor="line-text">What the teacher said</label>
        <textarea
          id="line-text"
          autoFocus
          rows={3}
          required
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {segment.unsure.length > 0 && (
          <p className="hint">Unsure: {segment.unsure.map((i) => words[i]).join(", ")}</p>
        )}
        <p role="alert" className="error">
          {error}
        </p>
        <div className="row">
          <button className="primary" disabled={busy || !text.trim()}>
            {changed ? "Save" : "This line is right"}
          </button>
          <button type="button" onClick={() => onDone(false)}>
            Cancel
          </button>
          {owner && segment.corrected && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(send(`${line}/undo`, "POST"))}
            >
              Undo last change
            </button>
          )}
        </div>
      </form>
      {owner && !history && (
        <button
          className="link"
          onClick={() =>
            send<History>(`${line}/history`)
              .then(setHistory)
              .catch((e: Error) => setError(e.message))
          }
        >
          Show history
        </button>
      )}
      {history && (
        <ol className="history" aria-label="History of this line">
          <li>
            <span className="hint">First version, made by the computer</span>
            {history.original_text}
          </li>
          {history.revisions.map((r, i) => (
            <li key={i} data-undone={r.undone || undefined}>
              <span className="hint">
                {PEOPLE[r.made_by]} {r.kind === "suggested" ? "suggested" : "saved"},{" "}
                {when.format(new Date(r.created_at))}
                {r.undone && (r.kind === "suggested" ? " (turned down)" : " (undone)")}
              </span>
              {r.text}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
