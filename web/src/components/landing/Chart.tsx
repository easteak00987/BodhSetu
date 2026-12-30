"use client";

import { useId } from "react";
import { Pills } from "@/components/Pills";
import { changeCaptions, COLOURS, SIZES, SPACING, useCaptionSettings } from "@/lib/captionSettings";

const ROWS: [keyof typeof SIZES, string][] = [
  ["Extra large", "আজ আমরা"],
  ["Large", "Database পড়ব।"],
  ["Medium", "এখন একটা example দেখি।"],
  ["Small", "প্রতিটি row আলাদা করে চেনা যায়।"],
];

/** An eye chart that sets the real caption size. */
export function Chart() {
  const captions = useCaptionSettings();
  const [ink, ground] = COLOURS[captions.colours];
  const name = useId();
  return (
    <section id="captions" className="chart" aria-labelledby="chart-title">
      <div className="wrap">
        <div>
          <h2 id="chart-title">Which line is easy to read?</h2>
          <p>
            Press the one that feels comfortable. This is your real caption size: it is remembered on
            this device and used for your own lectures.
          </p>
          <Pills
            name="Colours"
            options={Object.keys(COLOURS) as (keyof typeof COLOURS)[]}
            value={captions.colours}
            onChange={(colours) => changeCaptions({ colours })}
          />
          <Pills
            name="Line spacing"
            options={Object.keys(SPACING) as (keyof typeof SPACING)[]}
            value={captions.spacing}
            onChange={(spacing) => changeCaptions({ spacing })}
          />
        </div>
        <fieldset className="sheet" style={{ color: ink, background: ground, lineHeight: SPACING[captions.spacing] }}>
          <legend className="hidden">Caption size</legend>
          {ROWS.map(([size, text]) => (
            <label key={size} style={{ "--size": SIZES[size] } as React.CSSProperties}>
              <input
                type="radio"
                name={name}
                checked={captions.size === size}
                onChange={() => changeCaptions({ size })}
              />
              <span lang="bn">{text}</span>
              <small>{size}</small>
            </label>
          ))}
        </fieldset>
      </div>
    </section>
  );
}
