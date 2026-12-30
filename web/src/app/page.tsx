import Link from "next/link";
import { Chart } from "@/components/landing/Chart";
import { Hero } from "@/components/landing/Hero";
import { Living } from "@/components/landing/Living";
import { Loose } from "@/components/landing/Loose";
import { Pauses } from "@/components/landing/Pauses";
import { Voice } from "@/components/landing/Voice";
import "./landing.css";

const QUESTIONS = [
  ["Are the captions always right?", "No. A computer makes them, and some words will be wrong, most of all in noisy rooms. We have not yet measured how accurate they are on real lectures. Check important facts with your teacher or classmates."],
  ["Which files can I add?", "MP4, MKV, WebM, MP3, M4A and WAV. If your browser cannot play a video, the app makes a copy that it can."],
  ["Where does my recording go?", "The sound is sent to OpenAI to be turned into text. The file itself stays on the computer that runs BodhSetu, and you can choose to delete it when the captions are ready."],
  ["Can it caption YouTube videos?", "No. YouTube does not allow other apps to take the sound from its videos. A later version will show YouTube's own captions with your notes beside them."],
  ["Does it work live in class?", "Not yet. Live captions from a phone near the teacher are planned after corrections."],
];

export default function Page() {
  return (
    <div className="landing">
      <Hero />
      <Pauses />
      <Loose />
      <Chart />
      <Living />
      <section id="questions" className="questions wrap" aria-labelledby="questions-title">
        <h2 id="questions-title">Questions and honest answers</h2>
        <div>
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} name="questions">
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="close" aria-labelledby="close-title">
        <div className="wrap">
          <h2 id="close-title" lang="bn">
            <Voice line="প|রে|র ক্লা|স|টা প|ড়ে ফে|লু|ন|।" seed={0.7} />
          </h2>
          <p>Bring one recording. Reading starts when the captions are ready.</p>
          <Link href="/library" className="button primary big">
            Add a lecture
          </Link>
        </div>
      </section>
    </div>
  );
}
