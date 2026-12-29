import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy" };

export default function Page() {
  return (
    <article className="text">
      <h1>Privacy</h1>
      <p className="hint">Last changed 30 December 2026</p>
      <p>BodhSetu is a student project. Today it runs only on your own computer, without accounts.</p>
      <h2>What is stored</h2>
      <p>
        Your lecture files, the captions made from them, your corrections and your course words are
        stored on the computer that runs BodhSetu. The browser remembers your caption settings and
        your theme. There are no tracking cookies and no analytics.
      </p>
      <h2>What is sent to others</h2>
      <p>
        The sound of a lecture is sent to OpenAI to be turned into text, together with the lecture
        title, the course name and its course words. If you ask for suggested corrections, the
        lines around the unsure words are sent to OpenAI too. OpenAI handles this data under{" "}
        <a href="https://openai.com/policies/">its own policies</a>. Nothing else is sent.
      </p>
      <h2>Review links</h2>
      <p>
        If you make a review link, anyone who has it can read that one lecture and confirm words in
        it until the link ends or you cancel it. They cannot open your other lectures.
      </p>
      <h2>Deleting</h2>
      <p>
        Deleting a lecture deletes its file, captions, corrections and review links. This cannot be
        undone.
      </p>
      <h2>Before you record</h2>
      <p>A recording holds other people&apos;s voices. Ask your teacher first.</p>
    </article>
  );
}
