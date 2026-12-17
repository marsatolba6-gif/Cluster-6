"use client";

import { useId, useRef, useState } from "react";

export default function MilestoneRail({ children }) {
  const rail = useRef(null);
  const id = useId();
  const [position, setPosition] = useState(0);

  function sync() {
    const track = rail.current;
    const index = Array.from(track.children).reduce((best, child, i, all) => {
      const start = all[0].offsetLeft;
      return Math.abs(child.offsetLeft - start - track.scrollLeft) <
        Math.abs(all[best].offsetLeft - start - track.scrollLeft)
        ? i
        : best;
    }, 0);
    setPosition(index);
  }
  function move(direction) {
    const track = rail.current;
    const items = Array.from(track.children);
    const max = items.length - 1;
    const next = Math.min(max, Math.max(0, position + direction));
    const target = items[next].offsetLeft - items[0].offsetLeft;
    track.scrollTo({
      left: target,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
    setPosition(next);
  }

  return (
    <div className="milestone-rail">
      {children.length > 1 && (
        <div className="milestone-controls">
          <button
            type="button"
            aria-controls={id}
            aria-label="Previous milestone"
            disabled={position === 0}
            onClick={() => move(-1)}
          >
            ←
          </button>
          <span aria-live="polite">
            {position + 1} of {children.length}
          </span>
          <button
            type="button"
            aria-controls={id}
            aria-label="Next milestone"
            disabled={position === children.length - 1}
            onClick={() => move(1)}
          >
            →
          </button>
        </div>
      )}
      <ol
        ref={rail}
        id={id}
        className="milestone-track"
        tabIndex={0}
        aria-label="Milestone cards"
        onScroll={sync}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
          event.preventDefault();
          move(event.key === "ArrowLeft" ? -1 : 1);
        }}
      >
        {children}
      </ol>
    </div>
  );
}
