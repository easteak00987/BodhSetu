"use client";

import { useState } from "react";
import { send } from "@/lib/api";
import { Dialog } from "./Dialog";

export function AgainDialog({
  id,
  course,
  onClose,
}: {
  id: string;
  course: string | null;
  onClose: (started: boolean) => void;
}) {
  const [error, setError] = useState<string>();
  return (
    <Dialog title="Transcribe again" onClose={() => onClose(false)}>
      <p>
        The whole recording is sent to OpenAI again, and that is paid for again. It helps most after
        you add course words{course ? ` to ${course}` : ""}.
      </p>
      <p>Lines that people corrected stay corrected.</p>
      <p role="alert" className="error">
        {error}
      </p>
      <div className="row">
        <button
          className="primary"
          onClick={() =>
            send(`/lectures/${id}/again`, "POST")
              .then(() => onClose(true))
              .catch((e: Error) => setError(e.message))
          }
        >
          Make new captions
        </button>
        <button onClick={() => onClose(false)}>Keep these</button>
      </div>
    </Dialog>
  );
}
