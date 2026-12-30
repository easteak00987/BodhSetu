/**
 * Text with a dotted line under the words the computer was unsure about.
 * After a correction, `before` is the old text, and the words that are new turn over.
 */
export function Words({
  text,
  unsure,
  from = 0,
  label = false,
  before,
}: {
  text: string;
  unsure: number[];
  from?: number;
  label?: boolean;
  before?: string;
}) {
  if (!unsure.length && !before) return text;
  const old = before?.split(" ");
  return text.split(" ").map((word, i) => {
    const space = i ? " " : "";
    if (!unsure.includes(from + i)) {
      if (!old || old.includes(word)) return space + word;
      return (
        <span key={`${i} ${word}`}>
          {space}
          <span className="turned">{word}</span>
        </span>
      );
    }
    return (
      <span key={i}>
        {space}
        <span className="unsure">{word}</span>
        {label && <span className="hidden"> (unsure)</span>}
      </span>
    );
  });
}
