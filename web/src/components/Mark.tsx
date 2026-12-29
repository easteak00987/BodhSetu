/** A bridge whose hangers are a sound wave. */
export function Mark() {
  const bars = [9, 13, 16, 17.5, 16, 13, 9];
  return (
    <svg className="mark" viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="var(--river)" />
      {bars.map((h, i) => (
        <rect key={i} x={5.2 + i * 3.2} y={22 - h} width="1.9" height={h} rx=".95" fill="var(--marigold)" />
      ))}
      <rect x="4" y="23.6" width="24" height="2.2" rx="1.1" fill="#fff" />
    </svg>
  );
}
