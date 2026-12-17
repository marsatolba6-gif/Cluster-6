"use client";

import { useEffect, useRef, useState } from "react";

const sections = [
  ["overview", "Overview"],
  ["seasons", "Seasons"],
  ["milestones", "Milestones"],
];

export default function HomeSections() {
  const nav = useRef(null);
  const [current, setCurrent] = useState("overview");

  useEffect(() => {
    const anchors = sections.map(([id]) => document.getElementById(id));
    let frame = 0;
    function update() {
      frame = 0;
      const bar = nav.current;
      if (!bar?.offsetHeight) return;
      const threshold = bar.getBoundingClientRect().bottom + 8;
      let active = "overview";
      for (const [index, entry] of sections.entries()) {
        if (anchors[index]?.getBoundingClientRect().top <= threshold)
          active = entry[0];
      }
      setCurrent(active);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
    const main = document.getElementById("main");
    const observer =
      typeof ResizeObserver === "function" && main
        ? new ResizeObserver(schedule)
        : null;
    observer?.observe(main);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
    };
  }, []);

  return (
    <nav
      ref={nav}
      className="section-navigation"
      aria-label="Homepage sections"
    >
      <div className="wrap">
        {sections.map(([id, label]) => (
          <a
            href={"#" + id}
            key={id}
            aria-current={current === id ? "location" : undefined}
          >
            {label}
          </a>
        ))}
      </div>
    </nav>
  );
}
