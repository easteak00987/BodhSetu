"use client";

import { useEffect, useRef, useState } from "react";
import { XIcon } from "@phosphor-icons/react/dist/ssr/X";
import { type Course, send } from "@/lib/api";
import { Dialog } from "./Dialog";

/** The technical words of a course. They are sent with the sound, so they are heard right. */
export function CourseWords({ course: name, onClose }: { course: string; onClose: () => void }) {
  const [course, setCourse] = useState<Course>();
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<string[]>();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string>();
  const [said, setSaid] = useState<string>();
  const box = useRef<HTMLTextAreaElement>(null);

  const fail = (problem: unknown) => setError((problem as Error).message);

  useEffect(() => {
    send<Course>("/courses", "POST", { name }).then(setCourse).catch(fail);
  }, [name]);

  async function add(words: { term: string; other_spellings?: string[] }[], source: string) {
    if (!course || !words.length) return false;
    setError(undefined);
    try {
      setCourse(await send<Course>(`/courses/${course.id}/terms`, "POST", { terms: words, source }));
      setSaid(words.length === 1 ? "1 word added." : `${words.length} words added.`);
      return true;
    } catch (problem) {
      fail(problem);
      return false;
    }
  }

  async function addTyped(event: React.FormEvent) {
    event.preventDefault();
    // One word on each line. After "=" come ways it is often written wrong.
    const words = typed
      .split("\n")
      .map((line) => {
        const [term, others = ""] = line.split("=");
        const other_spellings = others.split(",").map((o) => o.trim()).filter(Boolean);
        return { term: term.trim(), other_spellings };
      })
      .filter((word) => word.term);
    if (await add(words, "student")) setTyped("");
    box.current?.focus();
  }

  async function readSlides(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file || !course) return;
    setReading(true);
    setError(undefined);
    setFound(undefined);
    try {
      const words = await send<string[]>(`/courses/${course.id}/slides`, "POST", file);
      setFound(words);
      setPicked(new Set());
    } catch (problem) {
      fail(problem);
    }
    setReading(false);
    input.value = "";
  }

  async function remove(id: string, term: string) {
    try {
      await send(`/courses/${course!.id}/terms/${id}`, "DELETE");
      setCourse({ ...course!, terms: course!.terms.filter((t) => t.id !== id) });
      setSaid(`${term} removed.`);
      box.current?.focus();
    } catch (problem) {
      fail(problem);
    }
  }

  return (
    <Dialog title={`Course words: ${name}`} onClose={onClose}>
      <p className="hint">
        Technical words your teacher uses. They are sent to OpenAI with the sound, so they are more
        likely to be written correctly. They help the next captions you make, not old ones.
      </p>
      {course && course.terms.length > 0 && (
        <ul className="words" aria-label="Words in this course">
          {course.terms.map((t) => (
            <li key={t.id}>
              <span>
                {t.term}
                {t.other_spellings.length > 0 && <small> not {t.other_spellings.join(", ")}</small>}
              </span>
              <button aria-label={`Remove ${t.term}`} onClick={() => remove(t.id, t.term)}>
                <XIcon aria-hidden weight="bold" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={addTyped}>
        <label htmlFor="new-words">Add words, one on each line</label>
        <textarea
          id="new-words"
          ref={box}
          rows={3}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          aria-describedby="words-help"
        />
        <p id="words-help" className="hint">
          To name a common mistake, write: Normalization = normal station
        </p>
        <button className="primary" disabled={!course || !typed.trim()}>
          Add words
        </button>
      </form>
      <div>
        <label htmlFor="slides">Or find words in your slides (PDF)</label>
        <input
          id="slides"
          type="file"
          accept=".pdf"
          disabled={!course || reading}
          onChange={(e) => readSlides(e.target)}
        />
        <p className="hint">The slides are read on this server and are not saved.</p>
      </div>
      {found && (
        <fieldset className="found">
          <legend>
            {found.length ? "Choose the words to add" : "No new words were found in these slides."}
          </legend>
          <div>
            {found.map((word) => (
              <label key={word}>
                <input
                  type="checkbox"
                  checked={picked.has(word)}
                  onChange={() => {
                    const next = new Set(picked);
                    if (!next.delete(word)) next.add(word);
                    setPicked(next);
                  }}
                />
                {word}
              </label>
            ))}
          </div>
          {found.length > 0 && (
            <button
              type="button"
              className="primary"
              disabled={!picked.size}
              onClick={async () => {
                const words = [...picked].map((term) => ({ term }));
                if (await add(words, "slides")) setFound(undefined);
              }}
            >
              Add {picked.size || ""} chosen
            </button>
          )}
        </fieldset>
      )}
      <p role="alert" className="error">
        {error}
      </p>
      <p role="status" className="hint">
        {reading ? "Reading the slides." : said}
      </p>
      <button type="button" onClick={onClose}>
        Close
      </button>
    </Dialog>
  );
}
