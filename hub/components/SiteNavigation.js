"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const visited = new Set();
const reducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
const adminRoute = (path) => path === "/admin" || path.startsWith("/admin/");

function focusDestination(main, heading) {
  const element = heading || main.querySelector("h1") || main;
  if (!element.hasAttribute("tabindex")) element.tabIndex = -1;
  element.focus({ preventScroll: true });
}

function RouteSkeleton({ variant }) {
  return (
    <div
      className={"route-skeleton route-skeleton-" + variant}
      aria-hidden="true"
    >
      <div className="hero">
        <span className="route-skeleton-label" />
        <span className="route-skeleton-title" />
      </div>
      <div className="route-skeleton-records">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

export function NavigationFeedback() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const route = pathname + (query ? "?" + query : "");
  const previous = useRef(null);
  const pending = useRef(null);
  const timer = useRef(null);
  const fallback = useRef(null);
  const skeletonTimer = useRef(null);
  const motion = useRef(null);
  const [working, setWorking] = useState(false);
  const [skeleton, setSkeleton] = useState(null);

  function finish() {
    clearTimeout(timer.current);
    clearTimeout(fallback.current);
    clearTimeout(skeletonTimer.current);
    setSkeleton(null);
    pending.current = null;
    setWorking(false);
  }

  function visitSection(main, id) {
    const section = document.getElementById(id);
    if (!section) return;
    section.scrollIntoView({
      behavior: reducedMotion() ? "instant" : "smooth",
    });
    focusDestination(main, section.querySelector("h2, h1") || section);
  }

  useEffect(() => {
    function start(event) {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const link = event.target.closest?.("a[href]");
      if (
        !link ||
        link.hasAttribute("download") ||
        (link.target && link.target !== "_self")
      )
        return;
      const url = new URL(link.href);
      if (
        url.origin !== location.origin ||
        adminRoute(url.pathname) ||
        adminRoute(location.pathname) ||
        url.pathname.startsWith("/files/") ||
        url.pathname.startsWith("/library/file/")
      )
        return;
      const destination = url.pathname + url.search;
      const homeSection =
        url.pathname === "/" &&
        /^#(?:overview|seasons|promotions|milestones)$/.test(url.hash);
      if (destination === location.pathname + location.search) {
        if (homeSection && link.matches(".main-nav-link")) {
          requestAnimationFrame(() =>
            visitSection(document.getElementById("main"), url.hash.slice(1)),
          );
        }
        return;
      }
      finish();
      pending.current = {
        destination,
        section:
          homeSection && link.matches(".main-nav-link")
            ? url.hash.slice(1)
            : null,
      };
      timer.current = setTimeout(() => setWorking(true), 150);
      const variant = {
        "/": "home",
        "/data": "roster",
        "/library": "library",
        "/photos": "photos",
      }[url.pathname];
      if (variant && !homeSection && url.pathname !== location.pathname) {
        skeletonTimer.current = setTimeout(() => {
          // Leave the prior view usable when its reader is already scrolled.
          const main = document.getElementById("main");
          if (scrollY < 100 && main && !main.contains(document.activeElement))
            setSkeleton(variant);
        }, 250);
      }
      fallback.current = setTimeout(finish, 15000);
    }
    function onPop() {
      finish();
    }
    document.addEventListener("click", start, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", start, true);
      window.removeEventListener("popstate", onPop);
      clearTimeout(timer.current);
      clearTimeout(fallback.current);
      clearTimeout(skeletonTimer.current);
      motion.current?.cancel();
    };
  }, []);

  useLayoutEffect(() => {
    const main = document.getElementById("main");
    if (!main) return;
    const earlier = previous.current;
    previous.current = route;
    if (earlier !== route) {
      const key = "cluster6:visited:" + pathname;
      let first = !visited.has(key);
      try {
        first = !sessionStorage.getItem(key);
        sessionStorage.setItem(key, "1");
      } catch {}
      visited.add(key);
      main.dataset.entrance = first ? "first" : "seen";
    }
    const destination = pending.current;
    finish();
    if (!earlier || earlier === route || adminRoute(pathname)) return;
    const changedPage = earlier.split("?")[0] !== pathname;
    if (changedPage && !reducedMotion()) {
      motion.current?.cancel();
      motion.current = main.animate([{ opacity: 0.84 }, { opacity: 1 }], {
        duration: 175,
        easing: "ease-out",
      });
    }
    const frame = requestAnimationFrame(() => {
      if (destination?.destination === route && destination.section)
        visitSection(main, destination.section);
      else if (changedPage) focusDestination(main);
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, route]);

  return (
    <>
      {working && <div className="navigation-progress" aria-hidden="true" />}
      {skeleton &&
        createPortal(
          <RouteSkeleton variant={skeleton} />,
          document.getElementById("main"),
        )}
    </>
  );
}

export function SiteFooter({ asOf, privateHub }) {
  const pathname = usePathname();
  if (adminRoute(pathname)) return null;
  return (
    <footer className="hub-end wrap pb-16" id="site-footer">
      <div>
        <small>Data as of {asOf}, Manila time</small>
        {privateHub && <small>Visible to cluster leaders only</small>}
      </div>
      <nav aria-label="Footer">
        <Link href="/">Dashboard</Link>
        <Link href="/library">Library</Link>
        <Link href="/photos">Photos</Link>
        <Link href="/data">Full roster</Link>
        <Link href="/about">About this site</Link>
      </nav>
      <Link className="admin-entry" href="/admin/login">
        Admin sign in
      </Link>
      <Link className="accent" href="#main">
        Back to top ↑
      </Link>
    </footer>
  );
}
