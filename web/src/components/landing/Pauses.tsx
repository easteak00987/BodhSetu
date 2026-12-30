import { Voice } from "./Voice";

const LINES = [
  { time: "0:01", text: "আ|জ|কে|র ক্লা|স শু|রু ক|রি|।" },
  { time: "0:05", text: "আ|জ Normalization প|ড়|ব|।" },
  { time: "0:10", text: "এ|খ|ন এ|ক|টা example দে|খি|।" },
];

export function Pauses() {
  return (
    <section id="how" className="pauses" aria-labelledby="how-title">
      <div className="wrap">
        <h2 id="how-title">Tall is loud. Flat is a pause.</h2>
        <ol lang="bn">
          {LINES.map((line, i) => (
            <li key={line.time}>
              <span className="number">{line.time}</span>
              <Voice line={line.text} seed={i * 1.9} />
            </li>
          ))}
        </ol>
        <div className="why">
          <p>
            <strong>The pauses do the cutting.</strong> BodhSetu measures how loud the recording is,
            fifty times a second. Where the teacher stops for a moment, one caption ends and the next
            begins. The heights above are a drawing, not a real recording.
          </p>
          <p>
            <strong>So the times are real.</strong> Each line keeps the start and end that were
            measured in your recording. The words arrive when they were said.
          </p>
        </div>
      </div>
    </section>
  );
}
