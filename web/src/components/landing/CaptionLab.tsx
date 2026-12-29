"use client";

import { useState } from "react";
import { Pills } from "@/components/Pills";
import { changeCaptions, COLOURS, SIZES, SPACING, useCaptionSettings } from "@/lib/captionSettings";

export function CaptionLab() {
  const [part, setPart] = useState(30);
  const captions = useCaptionSettings();
  const [ink, ground] = COLOURS[captions.colours];
  const look = {
    color: ink,
    background: ground,
    lineHeight: SPACING[captions.spacing],
    fontSize: `calc(${SIZES[captions.size]} * var(--caption-unit))`,
  };
  return (
    <section id="captions" className="lab wrap" aria-labelledby="lab-title">
      <div className="lead">
        <h2 id="lab-title">The same class, with and without words</h2>
        <p>Drag across the picture. Then set the captions to suit your eyes.</p>
      </div>
      <div className="compare" style={{ "--x": `${part}%` } as React.CSSProperties}>
        <Slide>
          <div className="captions" style={look} lang="bn">
            <p>
              <span>আজ আমরা Database Normalization</span>
              <span>নিয়ে আলোচনা করব।</span>
            </p>
          </div>
        </Slide>
        <div className="without" aria-hidden>
          <Slide>
            <div className="captions" style={{ ...look, background: "#1c2424" }}>
              <p>
                <span className="silence">
                  {Array.from({ length: 34 }, (_, i) => (
                    <i key={i} style={{ height: `${Math.round(20 + 80 * Math.abs(Math.sin(i * 1.3) * Math.cos(i * 0.4)))}%` }} />
                  ))}
                </span>
              </p>
            </div>
          </Slide>
        </div>
        <span className="tag left" aria-hidden>Without</span>
        <span className="tag right" aria-hidden>With BodhSetu</span>
        <input
          type="range"
          min={0}
          max={100}
          value={part}
          aria-label="Compare the class without captions and with captions"
          aria-valuetext={`${100 - part}% shown with captions`}
          onChange={(e) => setPart(Number(e.target.value))}
        />
        <span className="handle" aria-hidden />
      </div>
      <div className="tune">
        <Pills name="Size" options={Object.keys(SIZES) as (keyof typeof SIZES)[]} value={captions.size} onChange={(size) => changeCaptions({ size })} />
        <Pills name="Colours" options={Object.keys(COLOURS) as (keyof typeof COLOURS)[]} value={captions.colours} onChange={(colours) => changeCaptions({ colours })} />
        <Pills name="Line spacing" options={Object.keys(SPACING) as (keyof typeof SPACING)[]} value={captions.spacing} onChange={(spacing) => changeCaptions({ spacing })} />
        <p className="hint">Your choice is remembered and used for your own lectures.</p>
      </div>
    </section>
  );
}

function Slide({ children }: { children: React.ReactNode }) {
  return (
    <div className="slide">
      <div className="board">
        <p className="board-title">Database Normalization</p>
        <table>
          <thead>
            <tr>
              <th>student</th>
              <th>course</th>
              <th>teacher</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Rafi</td>
              <td>CSE 3103</td>
              <td>T. Ahmed</td>
            </tr>
            <tr>
              <td>Mitu</td>
              <td>CSE 3103</td>
              <td>T. Ahmed</td>
            </tr>
            <tr>
              <td>Mitu</td>
              <td>CSE 3105</td>
              <td>S. Akter</td>
            </tr>
          </tbody>
        </table>
      </div>
      {children}
    </div>
  );
}
