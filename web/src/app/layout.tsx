import type { Metadata, Viewport } from "next";
import "@fontsource-variable/noto-sans-bengali/wght.css";
import "@fontsource-variable/anek-bangla/standard.css";
import "./tokens.css";
import "./globals.css";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { THEME_SCRIPT } from "@/lib/theme.script";

const title = "BodhSetu: lectures you can read";
const description =
  "Large, timed captions and a transcript for university lectures that mix Bangla and English. Made for Deaf and hard-of-hearing students.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3010"),
  title: { default: title, template: "%s - BodhSetu" },
  description,
  openGraph: { title, description, siteName: "BodhSetu", type: "website" },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f7f6" },
    { media: "(prefers-color-scheme: dark)", color: "#061a1b" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <Header />
        <main id="main">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
