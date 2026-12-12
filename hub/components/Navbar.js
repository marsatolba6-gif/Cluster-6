"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useState, useRef, useEffect } from "react";
import {
  MountainSnow,
  Menu,
  X,
  FolderOpen,
  BookOpen,
  Images,
  Users,
  ArrowUpRight,
} from "lucide-react";
import { site } from "../config/site";
const sections = ["Dashboard", "Materials", "Lessons", "Photos", "Data"];
const icons = [FolderOpen, BookOpen, Images, Users];
const path = (name) => (name === "Dashboard" ? "/" : "/" + name.toLowerCase());
export function Shortcuts() {
  return (
    <nav
      aria-label="Quick links"
      className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8"
    >
      {sections.slice(1).map((name, i) => {
        const Icon = icons[i];
        return (
          <Link
            className="panel flex items-center gap-2 sm:gap-4 p-3 sm:p-5 font-semibold hover:bg-white/20 transition"
            key={name}
            href={path(name)}
          >
            <Icon className="accent" size={22} />
            {name}
            <ArrowUpRight size={17} className="ml-auto opacity-70" />
          </Link>
        );
      })}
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
          className="object-cover"
        />
        <div className="absolute inset-0 bg-black/55 bg-linear-to-b from-transparent to-[#061815]/80" />
      </div>
      <header
        className="sticky top-0 z-10 border-b border-white/15 bg-[#091513]/85 backdrop-blur-xl"
        onKeyDown={(e) => {
          if (open && e.key === "Escape") {
            set(false);
            toggle.current.focus();
          }
        }}
      >
        <div className="wrap flex h-17 items-center justify-between">
          <Link
            href="/"
            onClick={() => set(false)}
            className="flex items-center gap-3 text-xl font-bold tracking-tight"
          >
            <MountainSnow size={34} className="accent" />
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
              " absolute inset-x-0 top-full flex-col bg-[#101e1b] px-5 md:static md:flex md:flex-row md:bg-transparent md:p-0 md:h-full md:gap-9"
            }
          >
            {sections.map((name) => (
              <Link
                key={name}
                href={path(name)}
                onClick={() => set(false)}
                aria-current={current === path(name) ? "page" : undefined}
                className="flex items-center py-4 text-sm font-medium text-white/85 hover:text-white aria-[current]:text-(--accent) aria-[current]:border-b-2"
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
