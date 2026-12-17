"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";

import { useState, useRef, useEffect } from "react";
import { Menu, X } from "lucide-react";
import { site } from "../config/site";
import HomeSections from "./HomeSections";
const sections = ["Dashboard", "Materials", "Lessons", "Photos", "Data"];
const path = (name) => (name === "Dashboard" ? "/" : "/" + name.toLowerCase());
export function Shortcuts({ counts = [] }) {
  const descriptions = [
    "Guides and templates for your group.",
    "Notes from teaching sessions.",
    "Moments from our gatherings.",
    "The roster and leadership levels.",
  ];
  return (
    <nav id="chapters" aria-label="Chapters" className="chapters">
      <div className="label mb-5">Chapter index</div>
      <h2>Inside the Hub</h2>
      {sections.slice(1).map((name, i) => (
        <Link key={name} href={path(name)}>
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
          <span className="accent">Explore →</span>
        </Link>
      ))}
    </nav>
  );
}
export default function Navbar({ demo }) {
  const current = usePathname(),
    [open, set] = useState(false),
    toggle = useRef();
  useEffect(() => set(false), [current]);
  if (current === "/admin" || current.startsWith("/admin/")) return null;
  return (
    <header
      className={
        "sticky top-0 z-10" + (current === "/" ? " with-section-nav" : "")
      }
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
          className="md:hidden p-2.5"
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
          className={
            (open ? "flex" : "hidden") +
            " absolute inset-x-0 top-full flex-col  px-5 md:static md:flex md:flex-row md:bg-transparent md:p-0 md:h-full md:gap-9"
          }
        >
          {sections.map((name) => (
            <Link
              key={name}
              href={path(name)}
              onClick={() => set(false)}
              aria-current={current === path(name) ? "page" : undefined}
              className="flex min-w-11 justify-start md:justify-center items-center py-4 text-sm font-medium text-white/85 hover:text-white aria-[current]:text-(--accent-text) aria-[current]:border-b"
            >
              {name}
            </Link>
          ))}
        </nav>
      </div>
      {current === "/" && <HomeSections />}
    </header>
  );
}
