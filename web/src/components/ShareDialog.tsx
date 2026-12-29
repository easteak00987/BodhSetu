"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check";
import { type ReviewLink, send } from "@/lib/api";
import { Dialog } from "./Dialog";
import { Pills } from "./Pills";

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const DAYS = { "1 day": 1, "7 days": 7, "30 days": 30 };
const ROLES = { Classmate: "classmate", Teacher: "teacher" };

export function ShareDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [links, setLinks] = useState<ReviewLink[]>([]);
  const [role, setRole] = useState<keyof typeof ROLES>("Classmate");
  const [days, setDays] = useState<keyof typeof DAYS>("7 days");
  const [made, setMade] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string>();
  const url = `/lectures/${id}/links`;

  const fail = (problem: Error) => setError(problem.message);
  const load = useCallback(() => send<ReviewLink[]>(url).then(setLinks).catch(fail), [url]);
  useEffect(() => void load(), [load]);

  async function make() {
    setError(undefined);
    setCopied(false);
    try {
      const body = { role: ROLES[role], days: DAYS[days] };
      const { token } = await send<{ token: string }>(url, "POST", body);
      setMade(`${location.origin}/review/${token}`);
      load();
    } catch (problem) {
      fail(problem as Error);
    }
  }

  return (
    <Dialog title="Ask someone to check" onClose={onClose}>
      <p>
        Anyone with the link can read this one lecture and correct its lines until the link ends.
        They cannot open your other lectures.
      </p>
      {["localhost", "127.0.0.1"].includes(location.hostname) && (
        <p className="hint">
          BodhSetu runs only on this computer now, so for now the link opens only on this computer.
        </p>
      )}
      <Pills
        name="Who will check it"
        options={Object.keys(ROLES) as (keyof typeof ROLES)[]}
        value={role}
        onChange={setRole}
      />
      <Pills
        name="The link works for"
        options={Object.keys(DAYS) as (keyof typeof DAYS)[]}
        value={days}
        onChange={setDays}
      />
      <button className="primary" onClick={make}>
        Make a link
      </button>
      {made && (
        <div className="made">
          <label htmlFor="link">Copy this link now. It is shown only once.</label>
          <input id="link" readOnly value={made} onFocus={(e) => e.currentTarget.select()} />
          <button
            onClick={() =>
              navigator.clipboard
                .writeText(made)
                .then(() => setCopied(true))
                .catch(() => setError("Copying did not work. Select the link and copy it."))
            }
          >
            {copied && <CheckIcon aria-hidden weight="bold" className="draw" />}
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      )}
      {links.length > 0 && (
        <>
          <h3>Links that work now</h3>
          <ul className="links">
            {links.map((link) => {
              const about = `${link.role === "teacher" ? "Teacher" : "Classmate"}, until ${day.format(new Date(link.expires_at))}`;
              return (
                <li key={link.id}>
                  {about}
                  <button
                    aria-label={`Cancel link: ${about}`}
                    onClick={() =>
                      send(`${url}/${link.id}`, "DELETE")
                        .then(() => setMade(undefined))
                        .then(load)
                        .catch(fail)
                    }
                  >
                    Cancel link
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p role="alert" className="error">
        {error}
      </p>
      <button onClick={onClose}>Close</button>
    </Dialog>
  );
}
