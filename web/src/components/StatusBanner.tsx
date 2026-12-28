"use client";

import { useLive } from "@/lib/api";

type Status = { demo: boolean; speech_ready: boolean };
const never = () => false;

export function StatusBanner() {
  const { data } = useLive<Status>("/status", never);
  if (data?.demo)
    return (
      <p className="banner">
        <strong>DEMO DATA.</strong> These captions are made up and do not match the lecture.
      </p>
    );
  if (data && !data.speech_ready)
    return (
      <p className="banner">
        <strong>Captions are not set up yet.</strong> Add OPENAI_API_KEY to the .env file and
        restart the app.
      </p>
    );
  return null;
}
