"use client";

import { useState } from "react";
import { CheckIcon } from "@phosphor-icons/react/dist/ssr/Check";

export function DoubtDemo() {
  const [fixed, setFixed] = useState(false);
  return (
    <section className="doubt" aria-labelledby="doubt-title">
      <div className="wrap">
        <div>
          <h2 id="doubt-title">Unsure words look unsure</h2>
          <p>
            You should not have to hear a word to know it may be wrong. Words the computer doubted
            get a dotted line. You, a classmate or your teacher can fix them, and the first version
            is always kept.
          </p>
        </div>
        <div className="paper" data-fixed={fixed || undefined}>
          <p className="number">0:05</p>
          <p className="said" lang="bn">
            আজ আমরা Database{" "}
            {fixed ? (
              <span className="sure">Normalization</span>
            ) : (
              <span className="unsure">normal station</span>
            )}{" "}
            নিয়ে আলোচনা করব।
          </p>
          <div className="fix">
            {fixed ? (
              <>
                <p role="status">
                  <CheckIcon aria-hidden weight="bold" className="draw" /> Fixed. First version: “normal station”.
                </p>
                <button type="button" onClick={() => setFixed(false)}>
                  Undo
                </button>
              </>
            ) : (
              <>
                <p>
                  <strong>normal station</strong> may be wrong. Did the teacher say{" "}
                  <strong>Normalization</strong>?
                </p>
                <button type="button" className="primary" onClick={() => setFixed(true)}>
                  Yes, fix it
                </button>
              </>
            )}
          </div>
          <p className="hint">An example. Try the button.</p>
        </div>
      </div>
    </section>
  );
}
