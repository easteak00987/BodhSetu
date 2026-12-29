"use client";

import { Drawer, Format, Loupe, Riffle } from "@lucasmarkes/hairline/react";

const TOOLS = [
  { Figure: Riffle, title: "A library by course", text: "Every lecture you add stays in one place, grouped by course. Rename it, reopen it, or delete it with its files." },
  { Figure: Format, title: "A transcript that follows", text: "The line being spoken is marked by colour, weight and an arrow. Press any line to jump the video there." },
  { Figure: Loupe, title: "Course words first", text: "Give a course its technical terms, and they are sent along with the sound before the captions are made." },
  { Figure: Drawer, title: "Keep the video, or only the text", text: "Choose for each lecture. If you keep only the text, the recording is deleted when the captions are ready." },
];

export function Tools() {
  return (
    <section className="tools wrap" aria-labelledby="tools-title">
      <h2 id="tools-title">What you can do with a lecture</h2>
      <ul>
        {TOOLS.map(({ Figure, title, text }) => (
          <li key={title}>
            <div className="figure">
              <Figure aria-hidden={title !== "A library by course" || undefined} label={title} />
            </div>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
