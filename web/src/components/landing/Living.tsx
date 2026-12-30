"use client";

import { useState } from "react";
import { HoldButton } from "@/components/HoldButton";

/** A paragraph whose coloured words can be pressed. */
export function Living() {
  const [gone, setGone] = useState(false);
  return (
    <section className="living wrap" aria-labelledby="living-title">
      <h2 id="living-title">One lecture, in one paragraph</h2>
      <div className="para">
        <p>
          Keep it under <Turn options={["Databases", "Networks", "Physics"]} />. Press{" "}
          <Turn options={["0:18", "4:52", "31:07"]} /> and the video jumps there. Teach it words like{" "}
          <Turn options={["foreign key", "subnet mask", "entropy"]} /> so it expects them. Ask a{" "}
          <Turn options={["classmate", "teacher"]} /> to check the captions. Take them with you as{" "}
          <Turn options={["SRT", "VTT"]} />.{" "}
          {gone ? (
            <span className="gone" role="status">
              Now it is all gone.
            </span>
          ) : (
            "And when you are done with it,"
          )}{" "}
        </p>
        {gone ? (
          <button type="button" className="big" onClick={() => setGone(false)}>
            Start again
          </button>
        ) : (
          <HoldButton onConfirm={() => setGone(true)}>Hold to delete everything</HoldButton>
        )}
      </div>
      <p className="hint">The coloured words can be pressed. Nothing here is saved or deleted.</p>
    </section>
  );
}

function Turn({ options }: { options: string[] }) {
  const [at, setAt] = useState(0);
  return (
    <button type="button" className="turn" onClick={() => setAt((at + 1) % options.length)}>
      <span key={at}>{options[at]}</span>
    </button>
  );
}
