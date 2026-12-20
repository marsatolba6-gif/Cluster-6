"use client";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";

import { useState, useRef, useEffect } from "react";
import { Menu, X } from "lucide-react";
import { site } from "../config/site";
import { EditorialLabel } from "./ui";
import { homeSections, useHomeSection } from "./HomeSections";

const chapters = ["Materials", "Lessons", "Photos", "Data"];
const chapterPath = (name) => "/" + name.toLowerCase();
export function Shortcuts({ counts = [] }) {
  const descriptions = [
    "Guides and templates for your group.",
    "Notes from teaching sessions.",
    "Moments from our gatherings.",
    "The roster and leadership levels.",
  ];
  return (
    <nav id="chapters" aria-label="Chapters" className="chapters">
      <EditorialLabel index="09">Chapter index</EditorialLabel>
      <h2>Inside the Hub</h2>
      <p className="chapter-intro">
        Find the notes, resources and people behind the year.
      </p>
      {chapters.map((name, i) => (
        <Link key={name} href={chapterPath(name)}>
          <span className="label">{["I", "II", "III", "IV"][i]}</span>
          <strong>{name}</strong>
          <p>{descriptions[i]}</p>
          <small>
            {counts[i] > 0
              ? counts[i] +
                (i === 3
                  ? counts[i] === 1
                    ? " person"
                    : " people"
                  : counts[i] === 1
                    ? " item"
                    : " items")
              : ""}
          </small>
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
  const activeSection = useHomeSection(current, header);
  const year = useSearchParams().get("year");
  const yearQuery = /^\d{4}$/.test(year) ? "?year=" + year : "";
  const onSeason = current.startsWith("/seasons/");
  const items = [
    ...homeSections.map(([id, name]) => ({
      name,
      href: "/" + yearQuery + "#" + id,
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
      active:
        current === "/library"
          ? "page"
          : chapters.slice(0, 3).some((name) => chapterPath(name) === current)
            ? "true"
            : undefined,
    },
    {
      name: "Roster",
      href: "/data",
      active: current === "/data" ? "page" : undefined,
    },
  ];
  useEffect(() => set(false), [current]);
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
          {items.map(({ name, href, active }) => (
            <Link
              key={name}
              href={href}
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
