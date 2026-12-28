import type { Lecture } from "@/lib/api";

const STAGES: Record<string, string> = {
  waiting: "Waiting to start",
  preparing: "Step 1 of 2: preparing the file",
  transcribing: "Step 2 of 2: making captions",
};

export function LectureProgress({ lecture }: { lecture: Lecture }) {
  const label = STAGES[lecture.stage] ?? "Working";
  const percent = Math.round(lecture.progress * 100);
  return (
    <div className="progress">
      <span>
        {label}
        {lecture.stage !== "waiting" && <span className="number"> {percent}%</span>}
      </span>
      <progress aria-label={`${lecture.title}: ${label}`} max={100} value={percent} />
    </div>
  );
}
