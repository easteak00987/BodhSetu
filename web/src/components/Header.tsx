"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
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
              <Sections />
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

const SECTIONS = { how: "How it works", captions: "Captions", questions: "Questions" };

/** The marker glides to the section that is being read. */
function Sections() {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = row.current!;
    const links = [...box.querySelectorAll("a")];
    const marker = box.querySelector("i")!;
    const watch = new IntersectionObserver(
      (seen) => {
        for (const { target, isIntersecting } of seen) {
          const link = links.find((a) => a.hash === `#${target.id}`)!;
          link.toggleAttribute("data-here", isIntersecting);
          if (!isIntersecting) continue;
          marker.style.translate = `${link.offsetLeft}px`;
          marker.style.width = `${link.offsetWidth}px`;
        }
      },
      { rootMargin: "-50% 0px" },
    );
    for (const id of Object.keys(SECTIONS)) watch.observe(document.getElementById(id)!);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={row} className="sections wide">
      {Object.entries(SECTIONS).map(([id, name]) => (
        <a key={id} href={`#${id}`}>{name}</a>
      ))}
      <i aria-hidden />
    </div>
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
        switchTheme(box.left + box.width / 2);
      }}
    >
      {dark ? <MoonIcon aria-hidden weight="fill" /> : <SunIcon aria-hidden weight="fill" />}
    </button>
  );
}
