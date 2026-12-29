"use client";

import { useRef } from "react";
import { useProgress } from "@/lib/useProgress";

const PIECES = [
  { time: "0:01", text: "আজকের ক্লাস শুরু করি।" },
  { time: "0:05", text: "আজ আমরা Database Normalization নিয়ে আলোচনা করব।" },
  { time: "0:10", text: "এখন একটা example দেখি।" },
];
const STEPS = [
  { title: "Your lecture is one long sound", text: "Add a video or a sound file. The app reads how loud it is, fifty times a second." },
  { title: "It is cut where the teacher pauses", text: "Each piece keeps the start and end time that was measured in the recording." },
  { title: "Every piece becomes a line", text: "The words appear at the moment they were said, so captions and video stay together." },
];
/** A fixed drawing, not a real recording. Rounded, so the server and the browser agree. */
const height = (piece: number, i: number) =>
  Math.round(20 + 80 * Math.abs(Math.sin(i * 1.9 + piece * 2.1) * Math.cos(i * 0.47 + piece)));

export function PauseStory() {
  const section = useRef<HTMLElement>(null);
  useProgress(section);
  return (
    <section ref={section} id="how" className="story" aria-labelledby="how-title">
      <div className="pin">
        <div className="wrap">
          <h2 id="how-title">How sound becomes text</h2>
          <div className="cut" aria-hidden>
            {PIECES.map((piece, n) => (
              <div key={piece.time} className="piece" style={{ "--n": n } as React.CSSProperties}>
                <div className="bars">
                  {Array.from({ length: 22 }, (_, i) => (
                    <i key={i} style={{ height: `${height(n, i)}%` }} />
                  ))}
                </div>
              </div>
            ))}
            {PIECES.map((piece, n) => (
              <p key={piece.time} className="line" style={{ "--n": n } as React.CSSProperties} lang="bn">
                <span className="number">{piece.time}</span> {piece.text}
              </p>
            ))}
          </div>
          <ol className="steps">
            {STEPS.map((step, n) => (
              <li key={step.title} style={{ "--n": n } as React.CSSProperties}>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
