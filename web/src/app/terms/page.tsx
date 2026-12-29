import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms" };

export default function Page() {
  return (
    <article className="text">
      <h1>Terms</h1>
      <p className="hint">Last changed 30 December 2026</p>
      <h2>Captions can be wrong</h2>
      <p>
        A computer makes the captions. Do not rely on them alone for exams, health, safety or legal
        matters. Check important facts with your teacher.
      </p>
      <h2>Use recordings you are allowed to use</h2>
      <p>
        Add only lectures you made or have permission to use. Do not use BodhSetu to get around
        copy protection, sign-ins or the rules of another service.
      </p>
      <h2>The software</h2>
      <p>
        The code is free under the{" "}
        <a href="https://github.com/easteak00987/BodhSetu/blob/main/LICENSE">MIT license</a> and
        comes without any warranty.
      </p>
    </article>
  );
}
