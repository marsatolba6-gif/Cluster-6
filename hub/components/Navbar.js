"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

import { useState, useRef, useEffect } from "react";
import { Menu, X } from "lucide-react";
import { site } from "../config/site";
import { EditorialLabel } from "./ui";
import { homeSections, useHomeSection } from "./HomeSections";

export function Shortcuts({ counts = [], index }) {
  const [materials = 0, lessons = 0, photos = 0, people = 0, series = 0] =
    counts;
  const count = (value, unit, plural = unit + "s") =>
    (value || 0) + " " + (value === 1 ? unit : plural);
  const chapters = [
    {
      name: "Library",
      path: "/library",
      copy: "Teaching notes and practical resources.",
      count:
        count(series, "series", "series") +
        " · " +
        count(lessons, "lesson") +
        " · " +
        count(materials, "material"),
    },
    {
      name: "Photos",
      path: "/photos",
      copy: "Moments from our gatherings.",
      count: photos ? count(photos, "photo") : "",
    },
    {
      name: "Data",
      path: "/data",
      copy: "The roster and leadership levels.",
      count: people ? count(people, "person", "people") : "",
    },
  ];
  return (
    <nav id="chapters" aria-label="Chapters" className="chapters">
      <EditorialLabel index={index}>Chapter index</EditorialLabel>
      <h2>Inside the Hub</h2>
      <p className="chapter-intro">
        Find the notes, resources and people behind the year.
      </p>
      {chapters.map(({ name, path, copy, count }, i) => (
        <Link key={name} href={path}>
          <span className="label">{["I", "II", "III"][i]}</span>
          <strong>{name}</strong>
          <p>{copy}</p>
          <small>{count}</small>
          <span className="accent">
            Explore{" "}
            <span className="row-arrow" aria-hidden="true">
              →
            </span>
          </span>
        </Link>
      ))}
    </nav>
  );
}
export default function Navbar({ demo }) {
  const current = usePathname(),
    [open, set] = useState(false),
    toggle = useRef(null),
    header = useRef(null);
  const router = useRouter();
  const activeSection = useHomeSection(current, header);
  const year = useSearchParams().get("year");
  const yearQuery = /^\d{4}$/.test(year) ? "?year=" + year : "";
  const onSeason = current.startsWith("/seasons/");
  const items = [
    ...homeSections.map(([id, name]) => ({
      name,
      href: "/" + yearQuery + "#" + id,
      section: true,
      active:
        current === "/" && id === activeSection
          ? "location"
          : onSeason && id === "seasons"
            ? "true"
            : undefined,
    })),
    {
      name: "Library",
      href: "/library",
      active: current === "/library" ? "page" : undefined,
    },
    {
      name: "Photos",
      href: "/photos",
      active: current === "/photos" ? "page" : undefined,
    },
    {
      name: "Roster",
      href: "/data",
      active: current === "/data" ? "page" : undefined,
    },
  ];
  useEffect(() => set(false), [current]);
  useEffect(() => {
    if (
      current.startsWith("/admin") ||
      navigator.connection?.saveData ||
      navigator.connection?.effectiveType === "2g"
    )
      return;
    if (!open && matchMedia("(max-width: 767px)").matches) return;
    const paths =
      current === "/"
        ? ["/data", "/library", "/photos"]
        : ["/" + yearQuery, "/data", "/library", "/photos"];
    const warm = paths
      .filter((href) => href !== current)
      .map((href, i) => setTimeout(() => router.prefetch(href), 220 + i * 240));
    return () => warm.forEach(clearTimeout);
  }, [current, open, router, yearQuery]);

  if (current === "/admin" || current.startsWith("/admin/")) return null;
  return (
    <header
      className="sticky top-0 z-10"
      ref={header}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          set(false);
      }}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          set(false);
          toggle.current.focus();
        }
      }}
    >
      <div className="wrap flex h-17 items-center justify-between">
        <Link href="/" onClick={() => set(false)} className="brand min-h-11">
          <span className="mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          {site.name}
          {demo && <span className="demo-badge">Demo data</span>}
        </Link>
        <button
          className="md:hidden min-h-11 min-w-11 p-2.5"
          aria-label="Toggle navigation"
          ref={toggle}
          aria-expanded={open}
          aria-controls="navigation"
          onClick={() => set(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav
          id="navigation"
          aria-label="Main navigation"
          className={
            (open ? "flex" : "hidden") +
            " absolute inset-x-0 top-full flex-col  px-5 md:static md:flex md:flex-row md:bg-transparent md:p-0 md:h-full md:gap-9"
          }
        >
          {items.map(({ name, href, active, section }) => (
            <Link
              key={name}
              href={href}
              scroll={section ? false : undefined}
              onFocus={() => router.prefetch(href.split("#")[0])}
              onPointerEnter={() => router.prefetch(href.split("#")[0])}
              onClick={() => set(false)}
              aria-current={active}
              className="main-nav-link flex min-h-11 min-w-11 justify-start md:justify-center items-center py-4 text-sm font-medium text-white/85 hover:text-white aria-[current]:text-(--accent-text)"
            >
              {name}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
