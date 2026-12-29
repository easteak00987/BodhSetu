"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoonIcon } from "@phosphor-icons/react/dist/ssr/Moon";
import { SunIcon } from "@phosphor-icons/react/dist/ssr/Sun";
import { switchTheme, useDark } from "@/lib/theme";
import { Mark } from "./Mark";
import { StatusBanner } from "./StatusBanner";

export function Header() {
  const path = usePathname();
  const home = path === "/";
  return (
    <header className={home ? "site over" : "site"}>
      {!home && <StatusBanner />}
      <div className="top">
        <Link href="/" className="brand">
          <Mark /> BodhSetu
        </Link>
        <nav aria-label="Main">
          {home ? (
            <>
              <a href="#how" className="wide">How it works</a>
              <a href="#captions" className="wide">Captions</a>
              <a href="#questions" className="wide">Questions</a>
              <Link href="/library" className="button small">My lectures</Link>
            </>
          ) : (
            !path.startsWith("/review/") && <Link href="/library">My lectures</Link>
          )}
          <ThemeButton />
        </nav>
      </div>
    </header>
  );
}

function ThemeButton() {
  const dark = useDark();
  return (
    <button
      type="button"
      className="theme"
      aria-label="Dark theme"
      aria-pressed={dark}
      title={dark ? "Use the light theme" : "Use the dark theme"}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        switchTheme(box.left + box.width / 2, box.top + box.height / 2);
      }}
    >
      {dark ? <MoonIcon aria-hidden weight="fill" /> : <SunIcon aria-hidden weight="fill" />}
    </button>
  );
}
