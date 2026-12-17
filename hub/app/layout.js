export const dynamic = "force-dynamic";
import "./globals.css";
import { site } from "../config/site";
import {
  archiveDescription,
  archiveTitle,
  brandAssets,
  pageMetadata,
} from "../lib/site-metadata";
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
  ...pageMetadata(null, archiveDescription, "/"),
  metadataBase: new URL(site.url),
  applicationName: archiveTitle,
  other: { "apple-mobile-web-app-capable": "yes" },
  manifest: brandAssets.manifest,
  icons: {
    icon: { url: brandAssets.favicon, sizes: "any" },
    apple: { url: brandAssets.apple, sizes: "180x180", type: "image/png" },
  },
  appleWebApp: {
    capable: true,
    title: archiveTitle,
    statusBarStyle: "black-translucent",
  },
};
export const viewport = { themeColor: site.background, colorScheme: "dark" };

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body
        className={inter.variable}
        style={{
          "--bg": site.background,
          "--accent": site.primary,
          "--accent-text": site.accent,
        }}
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
