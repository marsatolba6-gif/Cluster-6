"use client";

import { useEffect, useState } from "react";

export const homeSections = [
  ["overview", "Overview"],
  ["seasons", "Seasons"],
  ["milestones", "Milestones"],
];

export function useHomeSection(pathname, header) {
  const [current, setCurrent] = useState("overview");

  useEffect(() => {
    if (pathname !== "/") return;
    let frame = 0;
    function update() {
      frame = 0;
      const threshold =
        (header.current?.getBoundingClientRect().bottom || 0) + 8;
      let active = "overview";
      for (const [id] of homeSections) {
        if (
          document.getElementById(id)?.getBoundingClientRect().top <= threshold
        )
          active = id;
      }
      setCurrent(active);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    const main = document.getElementById("main");
    const observer =
      main && typeof ResizeObserver === "function"
        ? new ResizeObserver(schedule)
        : null;
    if (observer) observer.observe(main);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
    };
  }, [pathname, header]);
  return current;
}
