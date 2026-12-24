"use client";

import { createContext, useContext, useRef, useState } from "react";
import LibraryPreview from "./LibraryPreview";

const SeriesContext = createContext(null);

async function fetchPreview(item, signal) {
  if (item.previewFrame) return { mode: "frame", url: item.previewFrame };
  if (!item.previewUrl) return null;
  const response = await fetch(item.previewUrl, { cache: "no-store", signal });
  if (!response.ok) throw Error("Preview unavailable.");
  return response.json();
}

export function SeriesViewer({ items, children }) {
  const dialog = useRef(null);
  const trigger = useRef(null);
  const request = useRef(null);
  const [id, setId] = useState(null);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const item = items.find((entry) => entry.id === id);
  const peers = items.filter((entry) => entry.kind === item?.kind);
  const index = peers.indexOf(item);
  const kind = item?.kind === "material" ? "material" : "lesson";

  async function show(nextId, button) {
    const next = items.find((entry) => entry.id === nextId);
    if (!next) return;
    if (button) trigger.current = button;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setId(nextId);
    setFile(null);
    setError(false);
    setBusy(true);
    if (!dialog.current.open) dialog.current.showModal();
    try {
      const result = await fetchPreview(next, controller.signal);
      if (!controller.signal.aborted) setFile(result);
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function step(offset) {
    const next = peers[index + offset];
    if (next) show(next.id);
  }

  return (
    <SeriesContext.Provider value={show}>
      {children}
      <LibraryPreview
        dialogRef={dialog}
        title={item?.title || "Series"}
        file={file}
        onClose={() => {
          request.current?.abort();
          setId(null);
          setFile(null);
          trigger.current?.focus();
        }}
        onKeyDown={(event) => {
          if (
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            !["ArrowLeft", "ArrowRight"].includes(event.key)
          )
            return;
          event.preventDefault();
          step(event.key === "ArrowLeft" ? -1 : 1);
        }}
      >
        {item && (
          <>
            <div className="library-row-actions">
              <button
                type="button"
                disabled={index < 1}
                onClick={() => step(-1)}
              >
                Previous {kind}
              </button>
              <span aria-live="polite" className="capitalize">
                {kind} {index + 1} of {peers.length}
              </span>
              <button
                type="button"
                disabled={index + 1 >= peers.length}
                onClick={() => step(1)}
              >
                Next {kind}
              </button>
            </div>
            <PublicLibraryActions
              title={item.title}
              download={item.download}
              external={item.external}
            />
            {busy && <p role="status">Opening preview…</p>}
            {error && (
              <p role="alert">
                The preview is unavailable. Try its download or source link.
              </p>
            )}
            {!busy && !error && !file && (
              <p>No in-site preview for this item.</p>
            )}
          </>
        )}
      </LibraryPreview>
    </SeriesContext.Provider>
  );
}

export function SeriesStart({ id }) {
  const show = useContext(SeriesContext);
  return (
    <button
      className="action public-library-start"
      type="button"
      onClick={(event) => show(id, event.currentTarget)}
    >
      Start with lesson 1
    </button>
  );
}

export default function PublicLibraryActions({
  id,
  title,
  previewUrl,
  previewFrame,
  download,
  external,
}) {
  const series = useContext(SeriesContext);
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
      setFile(await fetchPreview({ previewFrame, previewUrl }));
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
          onClick={(event) =>
            series ? series(id, event.currentTarget) : openPreview()
          }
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
      {!series && (previewUrl || previewFrame) && (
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
