import { useCallback, useEffect, useState } from "react";

export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8010";

export type Lecture = {
  id: string;
  title: string;
  course: string | null;
  status: "processing" | "ready" | "failed";
  stage: string;
  progress: number;
  error: string | null;
  duration_ms: number | null;
  has_video: boolean;
  has_media: boolean;
  demo: boolean;
  created_at: string;
};
export type Segment = { id: string; start_ms: number; end_ms: number; text: string };
export type Cue = { segment: number; start_ms: number; end_ms: number; lines: string[] };
export type LectureDetail = Lecture & {
  provider: string | null;
  model: string | null;
  segments: Segment[];
  cues: Cue[];
};

const OFFLINE = "LectureBridge is not answering. Check that it is running, then try again.";

/** FastAPI sends a sentence for our own errors and a list for input errors. */
export function errorText(body: string): string {
  try {
    const { detail } = JSON.parse(body);
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) return String(detail[0].msg).replace("Value error, ", "") + ".";
  } catch {}
  return "Something went wrong. Try again.";
}

export async function send<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API}/api${path}`, {
      method,
      cache: "no-store",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(OFFLINE);
  }
  const text = await response.text();
  if (!response.ok) throw new Error(errorText(text));
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Load data, and keep it fresh while `busy` says something is still being worked on. */
export function useLive<T>(path: string, busy: (data: T) => boolean) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      let again = true;
      try {
        const next = await send<T>(path);
        if (stopped) return;
        setData(next);
        setError(undefined);
        again = busy(next);
      } catch (problem) {
        if (stopped) return;
        setError((problem as Error).message);
      }
      if (again) timer = setTimeout(load, 1500);
    };
    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [path, turn, busy]);

  return { data, error, reload: useCallback(() => setTurn((n) => n + 1), []) };
}

export function upload(
  file: File,
  fields: { title: string; course: string; keep_media: string },
  onProgress: (part: number) => void,
) {
  const request = new XMLHttpRequest();
  const done = new Promise<Lecture>((resolve, reject) => {
    request.open("POST", `${API}/api/lectures?${new URLSearchParams(fields)}`);
    request.setRequestHeader("Content-Type", "application/octet-stream");
    request.upload.onprogress = (e) => onProgress(e.loaded / e.total);
    request.onload = () =>
      request.status === 201
        ? resolve(JSON.parse(request.responseText))
        : reject(new Error(errorText(request.responseText)));
    request.onerror = () => reject(new Error(OFFLINE));
    request.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    request.send(file);
  });
  return { done, cancel: () => request.abort() };
}

export function clock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const [h, m, s] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  const tail = `${String(m).padStart(h ? 2 : 1, "0")}:${String(s).padStart(2, "0")}`;
  return h ? `${h}:${tail}` : tail;
}
