"use client";

import { useRef, useState } from "react";
import LibraryPreview from "./LibraryPreview";

export default function PublicLibraryActions({
  title,
  previewUrl,
  previewFrame,
  download,
  external,
}) {
  const dialog = useRef(null);
  const lock = useRef(false);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function openPreview() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (previewFrame) setFile({ mode: "frame", url: previewFrame });
      else {
        const response = await fetch(previewUrl, { cache: "no-store" });
        if (!response.ok) throw Error();
        setFile(await response.json());
      }
      dialog.current.showModal();
    } catch {
      setError("The preview is unavailable. Try the file or source link.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="public-library-actions">
      {(previewUrl || previewFrame) && (
        <button
          type="button"
          disabled={busy}
          onClick={openPreview}
          aria-label={"Preview " + title}
        >
          {busy ? "Opening…" : "Preview"}
        </button>
      )}
      {download && (
        <a href={download} aria-label={"Download " + title}>
          Download <span aria-hidden="true">↓</span>
        </a>
      )}
      {external && (
        <a
          href={external}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={"Open " + title + " in a new tab"}
        >
          Open link <span aria-hidden="true">↗</span>
        </a>
      )}
      {error && <small role="alert">{error}</small>}
      {(previewUrl || previewFrame) && (
        <LibraryPreview
          dialogRef={dialog}
          title={title}
          file={file}
          onClose={() => setFile(null)}
        />
      )}
    </div>
  );
}
