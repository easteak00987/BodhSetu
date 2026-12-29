/** Text with a dotted line under the words the computer was unsure about. */
export function Words({
  text,
  unsure,
  from = 0,
  label = false,
}: {
  text: string;
  unsure: number[];
  from?: number;
  label?: boolean;
}) {
  if (!unsure.length) return text;
  return text.split(" ").map((word, i) => {
    const space = i ? " " : "";
    if (!unsure.includes(from + i)) return space + word;
    return (
      <span key={i}>
        {space}
        <span className="unsure">{word}</span>
        {label && <span className="hidden"> (unsure)</span>}
      </span>
    );
  });
}
