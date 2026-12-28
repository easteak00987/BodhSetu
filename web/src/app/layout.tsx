import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/noto-sans-bengali/wght.css";
import "./tokens.css";
import "./globals.css";
import { StatusBanner } from "@/components/StatusBanner";

export const metadata: Metadata = {
  title: "LectureBridge",
  description: "Readable captions for lectures in Bangla and English",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header>
          <StatusBanner />
          <div className="top">
            <Link href="/">LectureBridge</Link>
          </div>
        </header>
        <main id="main">{children}</main>
      </body>
    </html>
  );
}
