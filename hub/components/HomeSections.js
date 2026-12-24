"use client";

import { useLayoutEffect, useState } from "react";
import { readHomeSections } from "../lib/home-navigation.mjs";

const empty = { sections: [], active: null };

export function useHomeSections(pathname, yearQuery, header) {
  const [navigation, setNavigation] = useState(empty);

  useLayoutEffect(() => {
    if (pathname !== "/") return;
    const main = document.getElementById("main");
    let sections;
    let frame = 0;

    function update() {
      frame = 0;
      const threshold =
        (header.current?.getBoundingClientRect().bottom ?? 0) + 8;
      let active = sections[0]?.id ?? null;
      for (const { id } of sections) {
        if (
          document.getElementById(id)?.getBoundingClientRect().top <= threshold
        )
          active = id;
      }
      setNavigation((previous) =>
        previous.sections === sections && previous.active === active
          ? previous
          : { sections, active },
      );
    }

    function refresh() {
      cancelAnimationFrame(frame);
      sections = readHomeSections(main).filter(({ id, name }) => id && name);
      update();
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    refresh();
    // The header persists when Next.js replaces a year or streams the homepage.
    const content = new MutationObserver(refresh);
    content.observe(main, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["id", "data-home-nav"],
    });
    const size = new ResizeObserver(schedule);
    size.observe(main);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("hashchange", schedule);

    return () => {
      cancelAnimationFrame(frame);
      content.disconnect();
      size.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("hashchange", schedule);
    };
  }, [pathname, yearQuery, header]);

  return pathname === "/" ? navigation : empty;
}
