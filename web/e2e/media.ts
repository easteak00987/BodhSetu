import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

export const VIDEO = "test-results-media/lecture.mp4";

/** Twelve seconds with sound at 1-3, 5-7 and 9-11 seconds. */
export default function makeMedia() {
  mkdirSync("test-results-media", { recursive: true });
  const sound = "sine=300:d=12,volume='if(lt(mod(t+3,4),2),1,0.001)':eval=frame";
  execFileSync("ffmpeg", [
    ...["-y", "-v", "error", "-f", "lavfi", "-i", sound],
    ...["-f", "lavfi", "-i", "testsrc=s=640x360:r=25:d=12", "-pix_fmt", "yuv420p"],
    ...["-movflags", "+faststart", VIDEO],
  ]);
}
