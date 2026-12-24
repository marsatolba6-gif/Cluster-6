"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { libraryLink } from "../../../lib/library-config.mjs";
import {
  draftFiles,
  draftLinks,
  lessonAccept,
  lessonDates,
  maxBatchLessons,
} from "../../../lib/series-bulk.mjs";

async function request(input) {
  const response = await fetch("/admin/api/library", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hub-Action": "1" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(60_000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result)
    throw Error(result?.message || "Could not finish the request. Try again.");
  return result;
}

async function upload(id, slot, file, onProgress) {
  const { ticket, url, mime } = await request({
    action: "sign",
    id,
    slot,
    name: file.name,
    bytes: file.size,
  });
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.timeout = 180_000;
    xhr.setRequestHeader("Content-Type", mime);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable)
        onProgress(
          Math.min(100, Math.round((event.loaded / event.total) * 100)),
        );
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(Error("Storage could not receive " + file.name + "."));
    xhr.onerror = xhr.ontimeout = () =>
      reject(Error("Connection interrupted while sending " + file.name + "."));
    xhr.send(file);
  });
  onProgress(100);
  return ticket;
}

export default function BulkLessons({ series, today }) {
  const router = useRouter();
  const dialog = useRef(null);
  const [mode, setMode] = useState("files");
  const [links, setLinks] = useState("");
  const [rows, setRows] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [speaker, setSpeaker] = useState(series.speaker || "");
  const [start, setStart] = useState("");
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [failure, setFailure] = useState("");
  const [progress, setProgress] = useState({});
  const batch = useRef(null);
  const tickets = useRef(new Map());
  const saved = useRef(new Set());
  const running = useRef(false);
  const pick = useRef(false);

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);

  function close() {
    router.replace("/admin/library/series/" + series.id, { scroll: false });
    router.refresh();
  }

  function setDraft({ items, warnings }) {
    const tooMany = items.length > maxBatchLessons;
    setFailure(tooMany ? "Choose up to 100 lessons per upload." : "");
    setRows(tooMany ? [] : items);
    setWarnings(warnings);
  }

  async function chooseFiles(list) {
    const selected = Array.from(list);
    if (!selected.length || pick.current || started) return;
    if (selected.length > 200) {
      setFailure("Choose up to 200 files, including preview PDFs.");
      return;
    }
    pick.current = true;
    setBusy(true);
    try {
      setDraft(await draftFiles(selected, series.title, today));
    } catch {
      setFailure("Some files could not be read. Please choose them again.");
    } finally {
      pick.current = false;
      setBusy(false);
    }
  }

  function switchMode(next) {
    setMode(next);
    setDraft(
      next === "links"
        ? draftLinks(links, today, series.nextOrder)
        : { items: [], warnings: [] },
    );
  }

  function patch(id, fields) {
    setRows((previous) =>
      previous.map((row) => (row.id === id ? { ...row, ...fields } : row)),
    );
  }

  function applyDates() {
    const dates = lessonDates(start, 7, "", rows.length);
    if (!dates.length) {
      setFailure("Choose a start date.");
      return;
    }
    setRows((previous) =>
      previous.map((row, index) => ({ ...row, date: dates[index] })),
    );
    setFailure("");
  }

  function report(id, fields) {
    setProgress((previous) => ({
      ...previous,
      [id]: { ...previous[id], ...fields },
    }));
  }

  async function saveRow(row) {
    const link = row.file ? null : libraryLink(row.url);
    for (let attempt = 1; attempt <= 2; attempt++) {
      report(row.id, {
        status: attempt === 1 ? "Saving" : "Retrying",
        error: "",
      });
      try {
        const signed = {};
        for (const [slot, file] of [
          ["file", row.file],
          ["preview", row.preview],
        ]) {
          if (!file) continue;
          const key = row.id + ":" + slot;
          if (!tickets.current.has(key))
            tickets.current.set(
              key,
              await upload(row.id, slot, file, (percent) =>
                report(row.id, { [slot]: percent }),
              ),
            );
          signed[slot + "Ticket"] = tickets.current.get(key);
        }
        await request({
          action: "series-lesson",
          batch: batch.current,
          id: row.id,
          title: row.title,
          itemDate: row.date,
          speaker,
          category: "Series",
          url: link?.url,
          source: row.file
            ? "upload"
            : link.type === "link"
              ? "other"
              : "provider",
          ...signed,
        });
        saved.current.add(row.id);
        report(row.id, { status: "Saved" });
        return;
      } catch (error) {
        if (/upload expired/i.test(error.message)) {
          for (const slot of ["file", "preview"])
            tickets.current.delete(row.id + ":" + slot);
          report(row.id, { file: 0, preview: 0 });
        }
        if (attempt === 2)
          report(row.id, { status: "Failed", error: error.message });
      }
    }
  }

  async function run(event) {
    event.preventDefault();
    if (running.current || !rows.length) return;
    if (rows.some((row) => !row.title.trim() || !row.date)) {
      setFailure("Each lesson needs a title and date.");
      return;
    }
    running.current = true;
    setBusy(true);
    setFailure("");
    setStarted(true);
    batch.current ??= crypto.randomUUID();
    try {
      await request({
        action: "series-batch",
        batch: batch.current,
        series: series.id,
        items: rows.map((row) => row.id),
        published: true,
      });
      const queue = rows.filter((row) => !saved.current.has(row.id));
      async function worker() {
        for (let row = queue.shift(); row; row = queue.shift())
          await saveRow(row);
      }
      await Promise.all(
        Array.from({ length: Math.min(3, queue.length) }, worker),
      );
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
      running.current = false;
    }
  }

  const done = rows.filter(
    (row) => progress[row.id]?.status === "Saved",
  ).length;
  return (
    <dialog
      className="folder-dialog folder-upload-sheet"
      ref={dialog}
      aria-labelledby="upload-lessons"
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClose={close}
    >
      <form className="series-bulk content-form" onSubmit={run}>
        <div className="folder-dialog-head">
          <h2 id="upload-lessons">Add lessons</h2>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={() => dialog.current.close()}
          >
            ×
          </button>
        </div>
        <div className="folder-upload-body">
          <p className="folder-meta">
            {series.title}
            {!series.published && " · Private until the series is published"}
          </p>
          <fieldset disabled={busy || started}>
            <legend className="sr-only">Lesson sources</legend>
            {!started && (
              <>
                <div className="series-bulk-switch">
                  <button
                    type="button"
                    aria-pressed={mode === "files"}
                    onClick={() => switchMode("files")}
                  >
                    Files
                  </button>
                  <button
                    type="button"
                    aria-pressed={mode === "links"}
                    onClick={() => switchMode("links")}
                  >
                    Paste links
                  </button>
                </div>
                {mode === "files" ? (
                  <label
                    className="series-bulk-drop"
                    data-active={dragOver}
                    onDragOver={(event) => {
                      event.preventDefault();
                      if (!busy) setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDragOver(false);
                      if (!busy) chooseFiles(event.dataTransfer.files);
                    }}
                  >
                    <span>Drop files or tap to choose (PPTX, PDF)</span>
                    <input
                      type="file"
                      className="sr-only"
                      multiple
                      accept={lessonAccept}
                      onChange={(event) => {
                        chooseFiles(event.target.files);
                        event.target.value = "";
                      }}
                    />
                  </label>
                ) : (
                  <label>
                    One HTTPS link per line. Add a title with{" "}
                    <code>Title | link</code>.
                    <textarea
                      rows={4}
                      value={links}
                      onChange={(event) => {
                        setLinks(event.target.value);
                        setDraft(
                          draftLinks(
                            event.target.value,
                            today,
                            series.nextOrder,
                          ),
                        );
                      }}
                    />
                  </label>
                )}
                {!rows.length && !warnings.length && !busy && (
                  <p className="folder-meta">
                    {mode === "files"
                      ? "No files chosen yet."
                      : "No links added yet."}
                  </p>
                )}
                {warnings.length > 0 && (
                  <details open>
                    <summary>
                      {warnings.length} files or links skipped or flagged
                    </summary>
                    <ul>
                      {warnings.map((warning, index) => (
                        <li key={index}>{warning}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
            <ol className="series-bulk-rows">
              {rows.map((row, index) => {
                const number = series.nextOrder + index;
                const status = progress[row.id] || {};
                const total = (row.file?.size || 0) + (row.preview?.size || 0);
                const loaded =
                  (status.file || 0) * (row.file?.size || 0) +
                  (status.preview || 0) * (row.preview?.size || 0);
                const percent =
                  status.status === "Saved"
                    ? 100
                    : total
                      ? Math.min(99, loaded / total)
                      : 0;
                return (
                  <li key={row.id}>
                    <div className="folder-upload-row">
                      <span>{number}</span>
                      <input
                        aria-label={"Title for lesson " + number}
                        required
                        maxLength={180}
                        value={row.title}
                        onChange={(event) =>
                          patch(row.id, { title: event.target.value })
                        }
                      />
                      <input
                        type="date"
                        aria-label={"Date for lesson " + number}
                        required
                        value={row.date}
                        onChange={(event) =>
                          patch(row.id, { date: event.target.value })
                        }
                      />
                      {row.preview && (
                        <span
                          className="folder-meta"
                          title="PDF preview paired"
                        >
                          PDF ✓
                        </span>
                      )}
                      {!started && (
                        <button
                          type="button"
                          aria-label={"Remove lesson " + number}
                          onClick={() =>
                            setRows((previous) =>
                              previous.filter((entry) => entry.id !== row.id),
                            )
                          }
                        >
                          ×
                        </button>
                      )}
                    </div>
                    {started && (
                      <>
                        <progress
                          aria-label={"Progress for lesson " + number}
                          max={100}
                          value={percent}
                        />
                        <span className="folder-meta">
                          {status.status || "Waiting"}
                        </span>
                        {status.error && (
                          <p className="series-bulk-error">{status.error}</p>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ol>
            {!started && (
              <details className="series-admin-panel">
                <summary>More options</summary>
                <label>
                  Weekly dates starting from…
                  <input
                    type="date"
                    value={start}
                    onChange={(event) => setStart(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  disabled={!rows.length}
                  onClick={applyDates}
                >
                  Apply weekly dates
                </button>
                <label>
                  Speaker
                  <input
                    value={speaker}
                    maxLength={120}
                    onChange={(event) => setSpeaker(event.target.value)}
                  />
                </label>
              </details>
            )}
          </fieldset>
        </div>
        <div className="series-bulk-actions">
          {failure && <p role="alert">{failure}</p>}
          {started && (
            <p role="status">
              {done} of {rows.length} lessons uploaded.
            </p>
          )}
          {started && done === rows.length ? (
            <button
              type="button"
              className="folder-primary"
              onClick={() => dialog.current.close()}
            >
              Done
            </button>
          ) : (
            <button
              className="folder-primary"
              type="submit"
              disabled={busy || !rows.length}
            >
              {busy
                ? started
                  ? "Uploading…"
                  : "Checking files…"
                : started
                  ? "Retry failed"
                  : "Upload" +
                    (rows.length
                      ? " " +
                        rows.length +
                        (rows.length === 1 ? " lesson" : " lessons")
                      : "")}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
