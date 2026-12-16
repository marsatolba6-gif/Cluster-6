export const dynamic = "force-dynamic";
import "./globals.css";
import Navbar from "../components/Navbar";
import { site } from "../config/site";
export const metadata = {
  title: site.name + " Leadership Hub",
  robots: { index: false, follow: false },
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body style={{ "--accent": site.accent, "--primary": site.primary }}>
        <a className="sr-only focus:not-sr-only" href="#main">
          Skip to content
        </a>
        <Navbar />
        <main id="main" className="wrap pb-16">
          {children}
        </main>
      </body>
    </html>
  );
}
