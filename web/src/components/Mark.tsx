/** A ribbon that turns over: sound on one side, words on the other. */
export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="var(--words)" />
      <path d="M4 9.5c6 0 8 3 12 6.5v7C12 19.5 10 17.5 4 17.5z" fill="var(--sound)" />
      <path d="M28 9.5c-6 0-8 3-12 6.5v7c4-3.5 6-5.5 12-5.5z" fill="#fff" />
    </svg>
  );
}
