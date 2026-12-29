import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

export const VIDEO = "test-results-media/lecture.mp4";
export const LONGER = "test-results-media/longer.mp4"; // its fourth line has an unsure word

/** Sound at 1-3, 5-7, 9-11 (and 13-15) seconds. */
export default function makeMedia() {
  mkdirSync("test-results-media", { recursive: true });
  for (const [file, seconds] of [
    [VIDEO, 12],
    [LONGER, 16],
  ]) {
    const sound = `sine=300:d=${seconds},volume='if(lt(mod(t+3,4),2),1,0.001)':eval=frame`;
    execFileSync("ffmpeg", [
      ...["-y", "-v", "error", "-f", "lavfi", "-i", sound],
      ...["-f", "lavfi", "-i", `testsrc=s=640x360:r=25:d=${seconds}`, "-pix_fmt", "yuv420p"],
      ...["-movflags", "+faststart", String(file)],
    ]);
  }
}
