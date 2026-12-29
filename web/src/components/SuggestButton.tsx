"use client";

import { useState } from "react";
import { send } from "@/lib/api";

export function SuggestButton({
  id,
  more,
  onDone,
}: {
  id: string;
  more: boolean;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string>();

  async function ask() {
    setBusy(true);
    setSaid(undefined);
    try {
      const found = await send<number>(`/lectures/${id}/suggestions`, "POST");
      setSaid(
        found
          ? `${found === 1 ? "1 suggestion" : `${found} suggestions`} found. Nothing changes until you accept it.`
          : "No good suggestions were found for these lines.",
      );
      onDone();
    } catch (problem) {
      setSaid((problem as Error).message);
    }
    setBusy(false);
  }

  return (
    <>
      {more && (
        <button onClick={ask} disabled={busy} title="Sends the lines around unsure words to OpenAI">
          {busy ? "Looking for corrections" : "Suggest corrections"}
        </button>
      )}
      <p role="status" className="hint">
        {said}
      </p>
    </>
  );
}
