"use client";
import { useEffect, useRef, useState, useId } from "react";
import { Info } from "lucide-react";

// The initial HTML and accessible name always carry the final value.
export function Figure({
  value,
  emptyLabel = "Not yet reported",
  showEmptyLabel = false,
}) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      el.closest("#main")?.dataset.entrance !== "first" ||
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
      el.textContent = String(value);
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);
  return value == null ? (
    showEmptyLabel ? (
      <span className="unreported">
        <span aria-hidden="true">—</span>
        <small className="figure-empty-label">{emptyLabel}</small>
      </span>
    ) : (
      <span className="unreported" role="img" aria-label={emptyLabel}>
        —
      </span>
    )
  ) : (
    <span
      role="img"
      aria-label={String(value)}
      className="numeric-figure"
      style={{ minInlineSize: String(value).length + "ch" }}
    >
      <span aria-hidden="true" ref={ref}>
        {value}
      </span>
    </span>
  );
}
export function Hint({ label, children, inline = false }) {
  const id = useId(),
    [open, set] = useState(false);
  return (
    <span
      className={inline ? "hint hint-inline" : "hint"}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") set(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") set(false);
      }}
      onBlur={() => set(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          set(false);
        }
      }}
    >
      <button
        type="button"
        aria-label={"About " + label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => set(true)}
      >
        <Info size={16} aria-hidden="true" />
      </button>
      <span hidden={!open} role="tooltip" id={id}>
        {children}
      </span>
    </span>
  );
}
