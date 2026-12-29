import Link from "next/link";
import { Mark } from "./Mark";

export function Footer() {
  return (
    <footer className="foot">
      <div>
        <p className="brand">
          <Mark /> BodhSetu
        </p>
        <p className="hint">বোধ সেতু means a bridge to understanding.</p>
      </div>
      <nav aria-label="Footer">
        <Link href="/library">My lectures</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <a href="https://github.com/easteak00987/BodhSetu">Code on GitHub</a>
      </nav>
    </footer>
  );
}
