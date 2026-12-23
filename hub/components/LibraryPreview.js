"use client";

import { useEffect, useRef, useState } from "react";
import "./library-preview.css";

function PdfPreview({ url }) {
  const canvas = useRef(null);
  const [document, setDocument] = useState(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    let load;
    import("pdfjs-dist")
      .then((pdf) => {
        if (!active) return null;
        pdf.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).href;
        load = pdf.getDocument({
          url,
          isEvalSupported: false,
          enableXfa: false,
          useWasm: false,
        });
        return load.promise;
      })
      .then((pdf) => {
        if (active && pdf) setDocument(pdf);
      })
      .catch(() => {
        if (active)
          setError(
            "The PDF could not be opened. Reopen Preview or download the file.",
          );
      });
    return () => {
      active = false;
      load?.destroy().catch(() => {});
    };
  }, [url]);
  useEffect(() => {
    if (!document) return;
    let active = true;
    let draw;
    document
      .getPage(page)
      .then((sheet) => {
        if (!active || !canvas.current) return null;
        const base = sheet.getViewport({ scale: 1 });
        const viewport = sheet.getViewport({
          scale: Math.min(2, 1400 / Math.max(base.width, base.height)),
        });
        const target = canvas.current;
        target.width = viewport.width;
        target.height = viewport.height;
        draw = sheet.render({ canvas: target, viewport });
        return draw.promise;
      })
      .catch(() => {
        if (active) setError("This page could not render.");
      });
    return () => {
      active = false;
      draw?.cancel();
    };
  }, [document, page]);
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {!document && !error && <p role="status">Opening PDF…</p>}
      {document && (
        <div className="library-row-actions">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous page
          </button>
          <span aria-live="polite">
            Page {page} of {document.numPages}
          </span>
          <button
            disabled={page === document.numPages}
            onClick={() => setPage(page + 1)}
          >
            Next page
          </button>
        </div>
      )}
      <canvas
        ref={canvas}
        aria-label={"PDF page " + page}
        role="img"
        hidden={!document}
      />
    </>
  );
}

export default function LibraryPreview({
  dialogRef,
  title,
  file,
  onClose,
  onKeyDown,
  children,
}) {
  return (
    <dialog
      ref={dialogRef}
      className="library-preview"
      aria-label={"Preview " + title}
      onClose={onClose}
      onKeyDown={onKeyDown}
    >
      <div className="library-row-actions">
        <strong>{title}</strong>
        <button onClick={() => dialogRef.current.close()}>Close preview</button>
      </div>
      {children}
      {file?.mode === "pdf" && <PdfPreview key={file.url} url={file.url} />}
      {file?.mode === "frame" && (
        <iframe
          src={file.url}
          title={title}
          sandbox="allow-scripts allow-same-origin allow-presentation"
          referrerPolicy="no-referrer"
          allowFullScreen
        />
      )}
    </dialog>
  );
}
