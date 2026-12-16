"use client";
import { useEffect, useRef, useState, useId } from "react";
import { Info, ArrowLeft, ArrowRight } from "lucide-react";

// The initial HTML and accessible name always carry the final value.
export function Figure({ value }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      !value ||
      !window.IntersectionObserver ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let frame;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      function draw(time) {
        const progress = Math.min(1, Math.max(0, (time - start) / 480));
        el.textContent = String(Math.ceil(value * (1 - (1 - progress) ** 3)));
        if (progress < 1) frame = requestAnimationFrame(draw);
      }
      frame = requestAnimationFrame(draw);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);
  return value == null ? (
    <span className="unreported">
      <span aria-hidden="true">—</span>
      <span className="sr-only">Not yet reported</span>
    </span>
  ) : (
    <>
      <span aria-hidden="true" ref={ref}>
        {value}
      </span>
      <span className="sr-only">{value}</span>
    </>
  );
}
export function Hint({ label, children }) {
  const id = useId(),
    [open, set] = useState(false);
  return (
    <span
      className="hint"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") set(true);
      }}
      onMouseLeave={() => set(false)}
      onBlur={() => set(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") set(false);
      }}
    >
      <button
        type="button"
        aria-label={"About " + label}
        aria-describedby={id}
        aria-expanded={open}
        onFocus={() => set(true)}
        onClick={() => set(true)}
      >
        <Info size={16} />
      </button>
      <span hidden={!open} role="tooltip" id={id}>
        {children}
      </span>
    </span>
  );
}
export function Rail({ children }) {
  const track = useRef(),
    [bounds, set] = useState([true, true]);
  useEffect(() => {
    const t = track.current;
    const update = () =>
      set([
        t.scrollLeft < 2,
        t.scrollLeft + t.clientWidth >= t.scrollWidth - 2,
      ]);
    update();
    t.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      t.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  function move(dir) {
    const t = track.current;
    const step = t.children[1]?.offsetLeft - t.children[0].offsetLeft;
    if (step)
      t.scrollBy({
        left: dir * step,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }
  return (
    <div role="region" aria-label="Milestones" aria-roledescription="carousel">
      <div className="rail-tools">
        {[ArrowLeft, ArrowRight].map((Icon, i) => (
          <button
            key={i}
            disabled={bounds[i]}
            aria-label={i ? "Next milestone" : "Previous milestone"}
            onClick={() => move(i ? 1 : -1)}
          >
            <Icon size={20} />
          </button>
        ))}
      </div>
      <div
        className="rail"
        tabIndex={0}
        ref={track}
        aria-label="Use left and right arrow keys to browse"
        role="group"
        onKeyDown={(e) => {
          if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
          e.preventDefault();
          const card = e.target.closest("article");
          if (card) {
            const sibling =
              e.key === "ArrowLeft"
                ? card.previousElementSibling
                : card.nextElementSibling;
            sibling?.querySelector("summary").focus();
          } else move(e.key === "ArrowLeft" ? -1 : 1);
        }}
      >
        {children}
      </div>
    </div>
  );
}
