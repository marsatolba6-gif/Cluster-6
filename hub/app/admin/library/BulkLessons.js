"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { libraryLink, sourceLabels } from "../../../lib/library-config.mjs";
import {
  draftFiles,
  draftLinks,
  fileFingerprint,
  fileProblem,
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

const names = {
  2: "Add files or links",
  3: "Review lessons",
  4: "Save lessons",
};

export default function BulkLessons({ series, today, fresh }) {
  const back = "/admin/library/series/" + series.id;
  const [step, setStep] = useState(2);
  const [mode, setMode] = useState("files");
  const [files, setFiles] = useState([]);
  const [links, setLinks] = useState("");
  const [rows, setRows] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [speaker, setSpeaker] = useState(series.speaker || "");
  const [category, setCategory] = useState("Series");
  const [start, setStart] = useState(today);
  const [interval, setInterval] = useState("7");
  const [weekday, setWeekday] = useState("");
  const [published, setPublished] = useState(series.published);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [failure, setFailure] = useState("");
  const [progress, setProgress] = useState({});
  const batch = useRef(null);
  const tickets = useRef(new Map());
  const saved = useRef(new Set());
  const drag = useRef(null);
  const running = useRef(false);
  const heading = useRef(null);
  const dateForm = useRef(null);

  function go(next) {
    setFailure("");
    setStep(next);
    requestAnimationFrame(() => heading.current?.focus());
  }

  function chooseFiles(list) {
    const selected = Array.from(list);
    if (!selected.length) return;
    if (selected.length > 200) {
      setFailure("Select up to 200 files at a time, including preview PDFs.");
      return;
    }
    setFiles(selected);
    setFailure("");
  }

  async function review(event) {
    event.preventDefault();
    setFailure("");
    setBusy(true);
    try {
      const draft =
        mode === "files"
          ? await draftFiles(files, series.title, today)
          : draftLinks(links, today, series.nextOrder);
      setWarnings(draft.warnings);
      if (!draft.items.length)
        throw Error("Add at least one valid file or HTTPS link.");
      if (draft.items.length > maxBatchLessons)
        throw Error("Add up to 100 lessons per batch.");
      setRows(draft.items);
      go(3);
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }

  function patch(id, fields) {
    setRows((previous) =>
      previous.map((row) => (row.id === id ? { ...row, ...fields } : row)),
    );
  }

  async function replace(row, file, slot) {
    if (!file) return;
    setFailure("");
    const problem = fileProblem(file, slot === "preview" ? ["pdf"] : undefined);
    if (problem) {
      setFailure(file.name + " · " + problem + ".");
      return;
    }
    setBusy(true);
    try {
      const fingerprint = await fileFingerprint(file);
      if (
        rows.some(
          (entry) =>
            ((entry.id !== row.id || slot !== "file") &&
              entry.fingerprint === fingerprint) ||
            ((entry.id !== row.id || slot !== "preview") &&
              entry.previewFingerprint === fingerprint),
        )
      )
        throw Error("That file is already in this batch.");
      patch(
        row.id,
        slot === "file"
          ? { file, fingerprint }
          : { preview: file, previewFingerprint: fingerprint },
      );
    } catch (error) {
      setFailure(error.message);
    } finally {
      setBusy(false);
    }
  }

  function move(id, to) {
    setRows((previous) => {
      const index = previous.findIndex((row) => row.id === id);
      if (index < 0 || to < 0 || to >= previous.length || to === index)
        return previous;
      const next = [...previous];
      next.splice(to, 0, ...next.splice(index, 1));
      return next;
    });
  }

  function confirmReview(event) {
    event.preventDefault();
    const sources = rows
      .filter((row) => !row.file)
      .map((row) => libraryLink(row.url)?.url);
    if (
      !rows.length ||
      rows.some((row) => !row.title.trim() || !row.date) ||
      !category.trim()
    ) {
      setFailure("Fill in each title and date, and choose a category.");
      return;
    }
    if (
      sources.includes(undefined) ||
      new Set(sources).size !== sources.length
    ) {
      setFailure("Use a different valid HTTPS link for each lesson.");
      return;
    }
    go(4);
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
          category,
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

  async function run() {
    if (running.current) return;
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
        published,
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
  const percent = rows.length
    ? Math.round(
        rows.reduce((total, row) => {
          const state = progress[row.id];
          if (state?.status === "Saved") return total + 100;
          if (!row.file) return total;
          const bytes = row.file.size + (row.preview?.size || 0);
          const loaded =
            (state?.file || 0) * row.file.size +
            (state?.preview || 0) * (row.preview?.size || 0);
          return total + Math.min(99, loaded / bytes);
        }, 0) / rows.length,
      )
    : 0;
  const backLink = (
    <Link className="action" href={back}>
      {fresh ? "Open series" : "Back to series"} →
    </Link>
  );

  return (
    <section className="series-bulk content-form">
      {!busy && (
        <Link className="action" href={back}>
          ← {series.title}
        </Link>
      )}
      <h1>Add lessons</h1>
      <p className="label">Step {step} of 4</p>
      <h2 tabIndex={-1} ref={heading}>
        {names[step]}
      </h2>
      {step === 2 && (
        <form onSubmit={review}>
          <fieldset disabled={busy}>
            <legend className="sr-only">Lesson source</legend>
            <div className="series-bulk-switch">
              <button
                type="button"
                aria-pressed={mode === "files"}
                onClick={() => setMode("files")}
              >
                Upload files
              </button>
              <button
                type="button"
                aria-pressed={mode === "links"}
                onClick={() => setMode("links")}
              >
                Paste links
              </button>
            </div>
            {mode === "files" ? (
              <>
                <p className="muted">
                  Choose several PowerPoint or PDF files at once, up to 25 MB
                  each. A matching PDF becomes the PowerPoint preview.
                </p>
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
                  <span>Choose files or drop them here</span>
                  <input
                    type="file"
                    multiple
                    accept={lessonAccept}
                    onChange={(event) => {
                      chooseFiles(event.target.files);
                      event.target.value = "";
                    }}
                  />
                </label>
                <p role="status">
                  {files.length
                    ? files.length + " files selected"
                    : "No files selected"}
                </p>
              </>
            ) : (
              <label>
                One HTTPS link per line. Add a title using{" "}
                <code>Title | link</code>.
                <textarea
                  rows={7}
                  value={links}
                  onChange={(event) => setLinks(event.target.value)}
                  placeholder={"Lesson 1 | https://…\nLesson 2 | https://…"}
                />
              </label>
            )}
            <div className="series-bulk-actions">
              {backLink}
              <button
                disabled={mode === "files" ? !files.length : !links.trim()}
              >
                {busy ? "Checking…" : "Review lessons →"}
              </button>
            </div>
          </fieldset>
        </form>
      )}
      {warnings.length > 0 && step < 4 && (
        <details open className="series-bulk-warnings">
          <summary>{warnings.length} files or links to check</summary>
          <ul>
            {warnings.map((warning, index) => (
              <li key={index}>{warning}</li>
            ))}
          </ul>
        </details>
      )}
      {step === 3 && (
        <form onSubmit={confirmReview}>
          <fieldset disabled={busy}>
            <legend className="sr-only">Lesson details</legend>
            <p className="muted">
              Review the titles, dates, and order. Your first new lesson starts
              at {series.nextOrder}.
            </p>
            <div className="series-bulk-fields">
              <label>
                Speaker for all (optional)
                <input
                  value={speaker}
                  maxLength={120}
                  onChange={(event) => setSpeaker(event.target.value)}
                />
              </label>
              <label>
                Category for all
                <input
                  value={category}
                  maxLength={60}
                  required
                  onChange={(event) => setCategory(event.target.value)}
                />
              </label>
            </div>
            <details className="series-admin-panel" ref={dateForm}>
              <summary>Schedule lesson dates</summary>
              <div className="series-bulk-fields">
                <label>
                  Start date
                  <input
                    type="date"
                    value={start}
                    onChange={(event) => setStart(event.target.value)}
                  />
                </label>
                <label>
                  Days between lessons
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={interval}
                    onChange={(event) => setInterval(event.target.value)}
                  />
                </label>
                <label>
                  First lesson weekday
                  <select
                    value={weekday}
                    onChange={(event) => setWeekday(event.target.value)}
                  >
                    <option value="">Use start date</option>
                    {[
                      "Sunday",
                      "Monday",
                      "Tuesday",
                      "Wednesday",
                      "Thursday",
                      "Friday",
                      "Saturday",
                    ].map((day, index) => (
                      <option key={day} value={index}>
                        {day}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  const dates = lessonDates(
                    start,
                    Number(interval),
                    weekday,
                    rows.length,
                  );
                  if (!dates.length) {
                    setFailure(
                      "Enter a valid start date and an interval from 1 to 365 days.",
                    );
                    return;
                  }
                  setRows((previous) =>
                    previous.map((row, index) => ({
                      ...row,
                      date: dates[index],
                    })),
                  );
                  setFailure("");
                  dateForm.current.open = false;
                }}
              >
                Apply dates to all →
              </button>
            </details>
            <ol className="series-bulk-rows">
              {rows.map((row, index) => (
                <li
                  key={row.id}
                  onDragOver={(event) => {
                    if (drag.current) event.preventDefault();
                  }}
                  onDrop={(event) => {
                    if (!drag.current) return;
                    event.preventDefault();
                    move(drag.current, index);
                    drag.current = null;
                  }}
                >
                  <div className="series-bulk-row-head">
                    <span
                      draggable
                      onDragStart={(event) => {
                        drag.current = row.id;
                        event.dataTransfer.setData("text/plain", row.id);
                      }}
                      onDragEnd={() => {
                        drag.current = null;
                      }}
                      title="Drag to reorder"
                    >
                      Lesson {series.nextOrder + index}
                    </span>
                    <button
                      type="button"
                      aria-label={"Move " + row.title + " up"}
                      disabled={!index}
                      onClick={() => move(row.id, index - 1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={"Move " + row.title + " down"}
                      disabled={index === rows.length - 1}
                      onClick={() => move(row.id, index + 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      aria-label={"Remove " + row.title + " from batch"}
                      onClick={() =>
                        setRows((previous) =>
                          previous.filter((entry) => entry.id !== row.id),
                        )
                      }
                    >
                      Remove
                    </button>
                  </div>
                  <div className="series-bulk-fields">
                    <label>
                      Title
                      <input
                        required
                        maxLength={180}
                        value={row.title}
                        onChange={(event) =>
                          patch(row.id, { title: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      Lesson date
                      <input
                        required
                        type="date"
                        value={row.date}
                        onChange={(event) =>
                          patch(row.id, { date: event.target.value })
                        }
                      />
                    </label>
                  </div>
                  {row.file ? (
                    <details className="series-bulk-source">
                      <summary>
                        {row.file.name} ·{" "}
                        {row.preview
                          ? "PDF preview paired"
                          : /\.pdf$/i.test(row.file.name)
                            ? "PDF ready to preview"
                            : "Download only · no preview PDF"}
                      </summary>
                      <label>
                        Replace file
                        <input
                          type="file"
                          accept={lessonAccept}
                          onChange={(event) =>
                            replace(row, event.target.files[0], "file")
                          }
                        />
                      </label>
                      <label>
                        {row.preview
                          ? "Replace preview PDF"
                          : "Add preview PDF"}
                        <input
                          type="file"
                          accept=".pdf"
                          onChange={(event) =>
                            replace(row, event.target.files[0], "preview")
                          }
                        />
                      </label>
                      {row.preview && (
                        <button
                          type="button"
                          onClick={() =>
                            patch(row.id, {
                              preview: null,
                              previewFingerprint: null,
                            })
                          }
                        >
                          Remove preview
                        </button>
                      )}
                    </details>
                  ) : (
                    <label>
                      {sourceLabels[libraryLink(row.url)?.type] || "HTTPS"} link
                      <input
                        required
                        type="url"
                        maxLength={2048}
                        value={row.url}
                        onChange={(event) =>
                          patch(row.id, { url: event.target.value })
                        }
                      />
                    </label>
                  )}
                </li>
              ))}
            </ol>
            <div className="series-bulk-actions">
              <button type="button" onClick={() => go(2)}>
                ← Back to sources
              </button>
              <button disabled={!rows.length}>Continue to save →</button>
            </div>
          </fieldset>
        </form>
      )}
      {step === 4 && (
        <>
          <fieldset className="series-bulk-visibility" disabled={started}>
            <legend>Visibility</legend>
            <label>
              <input
                type="radio"
                checked={published}
                onChange={() => setPublished(true)}
              />{" "}
              Publish lessons
            </label>
            <label>
              <input
                type="radio"
                checked={!published}
                onChange={() => setPublished(false)}
              />{" "}
              Save as drafts
            </label>
          </fieldset>
          {!series.published && (
            <p className="muted">
              This series is a draft. Published lessons appear when the series
              is published.
            </p>
          )}
          <p className="muted">
            Each lesson is saved as it finishes. Keep this page open until the
            batch is done.
          </p>
          {started && (
            <>
              <label>
                {done} of {rows.length} lessons saved
                <progress max={100} value={percent} />
              </label>
              <ol className="series-bulk-rows">
                {rows.map((row) => {
                  const state = progress[row.id] || {};
                  return (
                    <li key={row.id}>
                      <strong>{row.title}</strong>{" "}
                      <span className="muted">
                        · {state.status || "Waiting"}
                      </span>
                      {state.status !== "Saved" && row.file && (
                        <label>
                          Lesson file
                          <progress
                            aria-label={row.title + " file"}
                            max={100}
                            value={state.file || 0}
                          />
                        </label>
                      )}
                      {state.status !== "Saved" && row.preview && (
                        <label>
                          Preview PDF
                          <progress
                            aria-label={row.title + " preview"}
                            max={100}
                            value={state.preview || 0}
                          />
                        </label>
                      )}
                      {state.error && (
                        <p className="series-bulk-error">{state.error}</p>
                      )}
                    </li>
                  );
                })}
              </ol>
            </>
          )}
          <div className="series-bulk-actions">
            {!started ? (
              <button type="button" onClick={() => go(3)}>
                ← Back to review
              </button>
            ) : (
              !busy && backLink
            )}
            {done < rows.length && (
              <button type="button" disabled={busy} onClick={run}>
                {busy
                  ? "Saving lessons…"
                  : started
                    ? "Retry failed →"
                    : "Save " + rows.length + " lessons →"}
              </button>
            )}
          </div>
          {done === rows.length && (
            <p role="status">All {done} lessons saved.</p>
          )}
        </>
      )}
      {failure && (
        <p className="series-bulk-error" role="alert">
          {failure}
        </p>
      )}
    </section>
  );
}
