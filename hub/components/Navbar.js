"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useState, useRef, useEffect } from "react";
import { Menu, X } from "lucide-react";
import { site } from "../config/site";
const sections = ["Dashboard", "Materials", "Lessons", "Photos", "Data"];
const path = (name) => (name === "Dashboard" ? "/" : "/" + name.toLowerCase());
export function Shortcuts() {
  const descriptions = [
    "Guides and templates for your group.",
    "Notes from teaching sessions.",
    "Moments from our gatherings.",
    "The roster and leadership levels.",
  ];
  return (
    <nav aria-label="Chapters" className="chapters">
      <div className="label mb-5">Chapters</div>
      {sections.slice(1).map((name, i) => (
        <Link key={name} href={path(name)}>
          <span className="accent">{["I", "II", "III", "IV"][i]}</span>
          <strong>{name}</strong>
          <p>{descriptions[i]}</p>
          <span>Explore →</span>
        </Link>
      ))}
    </nav>
  );
}
export default function Navbar() {
  const current = usePathname(),
    [open, set] = useState(false),
    toggle = useRef();
  useEffect(() => set(false), [current]);
  return (
    <>
      <div className="fixed inset-0 -z-10">
        <Image
          src={site.backgrounds[current] || site.backgrounds["/"]}
          alt=""
          fill
          preload
          sizes="100vw"
          className="object-cover grayscale"
        />
        <div className="absolute inset-0 bg-black/84" />
      </div>
      <header
        className="sticky top-0 z-10 border-b border-white/15 bg-[#090909]/95"
        onKeyDown={(e) => {
          if (open && e.key === "Escape") {
            set(false);
            toggle.current.focus();
          }
        }}
      >
        <div className="wrap flex h-17 items-center justify-between">
          <Link href="/" onClick={() => set(false)} className="brand">
            {site.name}
          </Link>
          <button
            className="md:hidden p-2"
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
              " absolute inset-x-0 top-full flex-col bg-[#090909] px-5 md:static md:flex md:flex-row md:bg-transparent md:p-0 md:h-full md:gap-9"
            }
          >
            {sections.map((name) => (
              <Link
                key={name}
                href={path(name)}
                onClick={() => set(false)}
                aria-current={current === path(name) ? "page" : undefined}
                className="flex items-center py-4 text-sm font-medium text-white/85 hover:text-white aria-[current]:text-(--accent) aria-[current]:border-b"
              >
                {name}
              </Link>
            ))}
          </nav>
        </div>
      </header>
    </>
  );
}
