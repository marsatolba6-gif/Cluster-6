"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { preparePdfCover, savePdfCover } from "./cover-actions";

const rendering = new Set();

async function drawCover(url) {
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).href;
  const task = pdf.getDocument({
    url,
    isEvalSupported: false,
    enableXfa: false,
    useWasm: false,
  });
  const canvas = document.createElement("canvas");
  try {
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: Math.min(1, 384 / Math.max(base.width, base.height)),
    });
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    await page.render({ canvas, viewport, background: "white" }).promise;
    return await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.8),
    );
  } finally {
    await task.destroy().catch(() => {});
    canvas.width = canvas.height = 0;
  }
}

export default function PdfSeriesCovers({ ids, showStatus = false }) {
  const router = useRouter();
  const key = ids.join(",");
  const [note, setNote] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!key) return;
    let active = true;
    async function run() {
      let saved = false;
      for (const id of key.split(",")) {
        if (!active) break;
        if (rendering.has(id)) continue;
        rendering.add(id);
        try {
          const first = await preparePdfCover(id);
          if (!first || !active) continue;
          if (showStatus) setNote("Making the series cover…");
          const blob = await drawCover(first.url);
          if (!active) continue;
          if (!blob || blob.type !== "image/webp")
            throw Error("Cover generation unavailable.");
          const form = new FormData();
          form.set("series", id);
          form.set("source", first.source);
          form.set("cover", blob, "cover.webp");
          const result = await savePdfCover(form);
          if (!result.ok) throw Error(result.error);
          saved = true;
          if (active && showStatus) setNote("Series cover saved.");
        } catch {
          if (active && showStatus) setNote("The PDF cover couldn’t be made.");
        } finally {
          rendering.delete(id);
        }
      }
      if (saved && active) router.refresh();
    }
    // Delay one task so development Strict Mode can discard its first effect.
    const timer = setTimeout(run, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, router, retry, showStatus]);
  return (
    showStatus &&
    note && (
      <p className="fine" role="status">
        {note}
        {note === "The PDF cover couldn’t be made." && (
          <button type="button" onClick={() => setRetry((value) => value + 1)}>
            Retry cover
          </button>
        )}
      </p>
    )
  );
}
