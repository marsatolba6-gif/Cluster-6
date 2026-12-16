export const dynamic = "force-dynamic";
import "./globals.css";
import { site } from "../config/site";
import Navbar from "../components/Navbar";
import localFont from "next/font/local";
import { demoEnabled } from "../lib/demo.mjs";
const inter = localFont({
  src: "./fonts/Inter.woff2",
  weight: "100 900",
  display: "swap",
  adjustFontFallback: false,
  variable: "--font-inter",
});
export const metadata = {
  title: site.name + " Leadership Hub",
  robots: { index: false, follow: false },
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body
        className={inter.variable}
        style={{ "--accent": site.primary, "--accent-text": site.accent }}
      >
        <a
          className="sr-only focus:not-sr-only focus:inline-flex focus:min-h-11 focus:items-center"
          href="#main"
        >
          Skip to content
        </a>
        <Navbar demo={demoEnabled()} />
        <main id="main" className="wrap pb-16">
          {children}
        </main>
      </body>
    </html>
  );
}
