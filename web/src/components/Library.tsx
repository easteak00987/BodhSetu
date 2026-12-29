"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { WaveformIcon } from "@phosphor-icons/react/dist/ssr/Waveform";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check";
import { FileTextIcon } from "@phosphor-icons/react/dist/ssr/FileText";
import { FilmSlateIcon } from "@phosphor-icons/react/dist/ssr/FilmSlate";
import { WarningIcon } from "@phosphor-icons/react/dist/ssr/Warning";
import { clock, type Lecture, send, useLive } from "@/lib/api";
import { HoldButton } from "./HoldButton";
import { LectureProgress } from "./Progress";
import { UploadForm } from "./UploadForm";

const working = (lectures: Lecture[]) => lectures.some((l) => l.status === "processing");
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function Library() {
  const { data, error, reload } = useLive<Lecture[]>("/lectures", working);
  const [editing, setEditing] = useState<Lecture>();
  const [deleting, setDeleting] = useState<Lecture>();
  const [leaving, setLeaving] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);

  const courses = [...new Set((data ?? []).flatMap((l) => l.course ?? []))].sort();
  const groups = [...courses, null].map((course) => ({
    course,
    lectures: (data ?? []).filter((l) => l.course === course),
  }));

  async function remove(lecture: Lecture) {
    await send(`/lectures/${lecture.id}`, "DELETE");
    setDeleting(undefined);
    setLeaving(lecture.id);
    heading.current?.focus();
    setTimeout(reload, 220); // after the row has closed up
  }

  return (
    <>
      <h1>Add a lecture</h1>
      <UploadForm courses={courses} onDone={reload} />

      <h2 ref={heading} tabIndex={-1}>
        Your lectures
      </h2>
      {error && (
        <p className="notice" role="alert">
          <WarningIcon aria-hidden /> {error} <button onClick={reload}>Try again</button>
        </p>
      )}
      {!data && !error && (
        <div className="skeleton" aria-hidden>
          <i />
          <i />
          <i />
        </div>
      )}
      {data?.length === 0 && (
        <div className="nothing">
          <p>Nothing here yet. Choose a lecture file above to get captions.</p>
        </div>
      )}
      {groups.map(
        ({ course, lectures }) =>
          lectures.length > 0 && (
            <section key={course ?? ""} aria-label={course ?? "No course"}>
              {courses.length > 0 && <h3>{course ?? "No course"}</h3>}
              <ul className="lectures">
                {lectures.map((lecture) => (
                  <li key={lecture.id} data-leaving={leaving === lecture.id || undefined}>
                    <div className="lecture">
                      <span className="kind" aria-hidden>
                        <Kind lecture={lecture} />
                      </span>
                      <div className="about">
                        <Link href={`/lectures/${lecture.id}`}>{lecture.title}</Link>
                        <p className="hint">
                          {lecture.duration_ms !== null && `${clock(lecture.duration_ms)}, `}
                          added {day.format(new Date(lecture.created_at))}
                          {!lecture.has_media && ", transcript only"}
                        </p>
                      </div>
                      <div className="state">
                        {lecture.status === "processing" && <LectureProgress lecture={lecture} />}
                        {lecture.status === "ready" && (
                          <span>
                            <CheckIcon aria-hidden /> Captions ready
                          </span>
                        )}
                        {lecture.status === "failed" && (
                          <span className="failed">
                            <WarningIcon aria-hidden /> Captions failed
                          </span>
                        )}
                      </div>
                      <div className="row">
                        <button
                          aria-label={`Rename ${lecture.title}`}
                          onClick={() => setEditing(lecture)}
                        >
                          Rename
                        </button>
                        <button
                          aria-label={`Delete ${lecture.title}`}
                          onClick={() => setDeleting(lecture)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}

      {editing && (
        <EditDialog
          lecture={editing}
          courses={courses}
          onClose={(changed) => {
            setEditing(undefined);
            if (changed) reload();
          }}
        />
      )}
      {deleting && (
        <DeleteDialog lecture={deleting} onDelete={remove} onClose={() => setDeleting(undefined)} />
      )}
    </>
  );
}

function Kind({ lecture }: { lecture: Lecture }) {
  if (!lecture.has_media) return <FileTextIcon weight="duotone" />;
  return lecture.has_video ? <FilmSlateIcon weight="duotone" /> : <WaveformIcon weight="bold" />;
}

function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    // The title is read out first, and an Enter key held too long cannot press a button here.
    element?.querySelector("h2")?.focus();
    return () => opener?.focus();
  }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="dialog-title">
      <h2 id="dialog-title" tabIndex={-1}>{title}</h2>
      {children}
    </dialog>
  );
}

function EditDialog({
  lecture,
  courses,
  onClose,
}: {
  lecture: Lecture;
  courses: string[];
  onClose: (changed: boolean) => void;
}) {
  const [error, setError] = useState<string>();

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await send(`/lectures/${lecture.id}`, "PATCH", {
        title: form.get("title"),
        course: form.get("course"),
      });
      onClose(true);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  return (
    <Dialog title="Rename lecture" onClose={() => onClose(false)}>
      <form onSubmit={save}>
        <label htmlFor="edit-title">Title</label>
        <input id="edit-title" name="title" defaultValue={lecture.title} required maxLength={200} />
        <label htmlFor="edit-course">Course (optional)</label>
        <input
          id="edit-course"
          name="course"
          list="edit-courses"
          defaultValue={lecture.course ?? ""}
          maxLength={100}
        />
        <datalist id="edit-courses">
          {courses.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <p role="alert" className="error">
          {error}
        </p>
        <div className="row">
          <button className="primary">Save</button>
          <button type="button" onClick={() => onClose(false)}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function DeleteDialog({
  lecture,
  onDelete,
  onClose,
}: {
  lecture: Lecture;
  onDelete: (lecture: Lecture) => Promise<void>;
  onClose: () => void;
}) {
  const [error, setError] = useState<string>();
  return (
    <Dialog title="Delete lecture" onClose={onClose}>
      <p>
        “{lecture.title}”, its captions and its file will be deleted. This cannot be undone.
      </p>
      <p className="hint">Press and hold to delete. With a keyboard, press Enter once.</p>
      <p role="alert" className="error">
        {error}
      </p>
      <div className="row">
        <button type="button" onClick={onClose}>
          Keep lecture
        </button>
        <HoldButton onConfirm={() => onDelete(lecture).catch((e: Error) => setError(e.message))}>
          Delete lecture
        </HoldButton>
      </div>
    </Dialog>
  );
}
