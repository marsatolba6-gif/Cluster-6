"use client";
import { tidyPersonName } from "../../../lib/person-name.mjs";
import { useEffect, useState, useRef } from "react";
import { roles, levels, rosterSince } from "../../../lib/roster-input.mjs";

function useRosterRequest() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function request(body, showRowErrors = false) {
    if (lock.current) return null;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/admin/api/roster", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Hub-Action": "1" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) {
        if (showRowErrors && data.errors) return { errors: data.errors };
        setError(data.message);
        return null;
      }
      return data;
    } catch {
      setError(
        "The request could not be completed. Check your connection and reload before retrying.",
      );
      return null;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { request, busy, error, clearError: () => setError("") };
}

function Actions({ busy, children, cancel = "/admin/roster" }) {
  return (
    <div className="admin-actions">
      <a href={cancel}>Cancel</a>
      <button className="send" disabled={busy}>
        {busy ? "Working…" : children}
      </button>
    </div>
  );
}

export function PersonForm({ person, today }) {
  const { request, busy, error } = useRosterRequest();
  const [level, setLevel] = useState(person?.level ?? "");
  const changed = person && level !== (person.level ?? "");
  const down =
    changed && level && levels.indexOf(level) < levels.indexOf(person.level);
  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const result = await request({
      ...data,
      action: person ? "edit" : "create",
      id: person?.id,
      version: person?.roster_version,
      effectiveDate: data.effectiveDate ?? today,
      confirmDown: data.confirmDown === "on",
    });
    if (result) window.location.assign("/admin/roster?saved=1");
  }
  return (
    <form onSubmit={submit} className="roster-form">
      <label>
        Name
        <input
          name="name"
          required
          maxLength={160}
          onBlur={(event) => {
            event.currentTarget.value = tidyPersonName(
              event.currentTarget.value,
            );
          }}
          defaultValue={person?.name}
        />
      </label>
      <label>
        Role
        <select name="role" defaultValue={person?.role ?? "Disciple"}>
          {roles.map((role) => (
            <option key={role}>{role}</option>
          ))}
        </select>
      </label>
      <label>
        Level
        <select
          name="level"
          value={level}
          onChange={(event) => setLevel(event.target.value)}
        >
          <option value="">No level</option>
          {levels.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
      <label>
        On roster since (optional)
        <input
          name="onRosterSince"
          type="date"
          max={today}
          defaultValue={person ? rosterSince(person) : today}
          aria-describedby="roster-date-note"
        />
      </label>
      <p id="roster-date-note">
        Backdated dates are recorded as entered, using Manila time. For a new
        record, a blank date uses today.
      </p>
      {changed && (
        <label>
          Effective date (optional)
          <input
            name="effectiveDate"
            type="date"
            max={today}
            defaultValue={today}
          />
        </label>
      )}
      {down && (
        <label className="roster-check">
          <input name="confirmDown" type="checkbox" required key={level} />{" "}
          Confirm move to a lower level
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <Actions
        busy={busy}
        cancel={person ? "/admin/roster/" + person.id : undefined}
      >
        Save person →
      </Actions>
    </form>
  );
}

export function StatusForm({ person }) {
  const [current, setCurrent] = useState(person);
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState("");
  const [undo, setUndo] = useState(false);
  const { request, busy, error } = useRosterRequest();
  async function change(reason) {
    const action = current.is_active ? "archive" : "restore";
    const result = await request({
      action,
      reason,
      id: current.id,
      version: current.roster_version,
    });
    if (result) {
      setCurrent(result.data);
      setShow(false);
      setMessage(
        result.data.is_active ? "Person restored." : "Person archived.",
      );
      setUndo(true);
    }
  }
  async function submit(event) {
    event.preventDefault();
    await change(new FormData(event.currentTarget).get("reason"));
  }
  return (
    <div className="roster-status">
      {current.is_active !== person.is_active && (
        <p>Current status · {current.is_active ? "Active" : "Archived"}</p>
      )}
      {message && (
        <p className="toast" role="status">
          {message}
        </p>
      )}
      {undo && (
        <button
          type="button"
          className="accent"
          disabled={busy}
          onClick={() => change("Undo previous status change")}
        >
          Undo
        </button>
      )}
      {!show ? (
        <button type="button" onClick={() => setShow(true)}>
          {current.is_active ? "Archive" : "Restore"}
        </button>
      ) : (
        <form className="roster-form" onSubmit={submit}>
          <label>
            Reason
            <textarea name="reason" rows={3} required maxLength={500} />
          </label>
          <div className="admin-actions">
            <button type="button" onClick={() => setShow(false)}>
              Cancel
            </button>
            <button className="send" disabled={busy}>
              {current.is_active ? "Confirm archive" : "Confirm restore"}
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

const bulkModes = [
  ["names", "Paste names"],
  ["spreadsheet", "Paste spreadsheet rows"],
];

export function BulkForm() {
  const [mode, setMode] = useState("names");
  const [drafts, setDrafts] = useState({ names: "", spreadsheet: "" });
  const [defaultRole, setDefaultRole] = useState("Disciple");
  const [defaultLevel, setDefaultLevel] = useState("");
  const [preview, setPreview] = useState(null);
  const { request, busy, error, clearError } = useRosterRequest();
  const entryTitle = useRef(null);
  const reviewTitle = useRef(null);
  const editing = useRef(false);
  const text = drafts[mode];

  useEffect(() => {
    if (preview) reviewTitle.current?.focus();
    else if (editing.current) {
      entryTitle.current?.focus();
      editing.current = false;
    }
  }, [preview]);

  async function submit(event) {
    event.preventDefault();
    const action = preview ? "import" : "preview";
    const result = await request(
      { action, mode, text, defaultRole, defaultLevel },
      true,
    );
    if (!result) return;
    if (action === "preview") setPreview(result);
    else if (result.errors) setPreview({ ...preview, errors: result.errors });
    else window.location.assign("/admin/roster?saved=1");
  }

  function edit() {
    editing.current = true;
    clearError();
    setPreview(null);
  }

  const issues = preview ? Object.keys(preview.errors).length : 0;
  const count = preview?.rows.length;
  const people = count === 1 ? "1 person" : count + " people";

  return (
    <form className="roster-form bulk-form" onSubmit={submit} aria-busy={busy}>
      {preview ? (
        <>
          <section className="bulk-review" aria-labelledby="bulk-review-title">
            <div className="label">Step 2 of 2</div>
            <h2 id="bulk-review-title" ref={reviewTitle} tabIndex={-1}>
              Review {people}
            </h2>
            <p>
              {issues
                ? `Fix ${issues === 1 ? "the flagged row" : issues + " flagged rows"} before adding people.`
                : "Check each name, role and level before saving."}
            </p>
            <ol className="bulk-rows">
              {preview.rows.map((row, index) => (
                <li
                  key={index}
                  className={
                    preview.errors[index + 1] ? "bulk-issue" : undefined
                  }
                >
                  <span className="bulk-row-number">{index + 1}</span>
                  <div>
                    <strong>{row.name || "Missing name"}</strong>
                    <small>
                      {row.role || "Missing role"} · {row.level || "No level"}
                    </small>
                    {preview.errors[index + 1] && (
                      <p>{preview.errors[index + 1]}</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
          {error && <p role="alert">{error}</p>}
          <div className="bulk-footer">
            <button type="button" onClick={edit} disabled={busy}>
              ← Edit list
            </button>
            {!issues && (
              <button type="submit" className="bulk-primary" disabled={busy}>
                {busy ? "Adding…" : "Add " + people + " to roster"}
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <div>
            <div className="label">Step 1 of 2</div>
            <h2 ref={entryTitle} tabIndex={-1}>
              Enter people
            </h2>
            <p>Choose how to paste up to 250 people.</p>
          </div>
          <fieldset className="bulk-modes">
            <legend className="sr-only">How to enter people</legend>
            {bulkModes.map(([value, label]) => (
              <label key={value}>
                <input
                  name="bulk-mode"
                  type="radio"
                  value={value}
                  checked={mode === value}
                  disabled={busy}
                  onChange={() => {
                    setMode(value);
                    clearError();
                  }}
                />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          {mode === "names" && (
            <div className="bulk-defaults">
              <label>
                Role for everyone
                <select
                  value={defaultRole}
                  disabled={busy}
                  onChange={(event) => {
                    setDefaultRole(event.target.value);
                    clearError();
                  }}
                >
                  {roles.map((role) => (
                    <option key={role}>{role}</option>
                  ))}
                </select>
              </label>
              <label>
                Level for everyone (optional)
                <select
                  value={defaultLevel}
                  disabled={busy}
                  onChange={(event) => {
                    setDefaultLevel(event.target.value);
                    clearError();
                  }}
                >
                  <option value="">No level</option>
                  {levels.map((level) => (
                    <option key={level}>{level}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="bulk-paste">
            <label htmlFor="bulk-paste-text">
              {mode === "names" ? "Names" : "Spreadsheet rows"}
            </label>
            <p id="bulk-paste-hint">
              {mode === "names"
                ? "Paste one name per line. Everyone gets the role and level selected above."
                : "Copy rows from Excel or Google Sheets, or paste CSV. Use Name, Role, then optional Level. A header row is optional."}
            </p>
            <textarea
              id="bulk-paste-text"
              required
              rows={6}
              maxLength={100000}
              value={text}
              readOnly={busy}
              aria-describedby="bulk-paste-hint"
              placeholder={
                mode === "names"
                  ? "Sample Person 01\nSample Person 02"
                  : "Name,Role,Level\nSample Person 01,Leader,Developing"
              }
              onChange={(event) => {
                setDrafts({ ...drafts, [mode]: event.target.value });
                clearError();
              }}
            />
          </div>
          <p>
            Preview checks for duplicates and missing details before anything is
            saved.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="bulk-footer">
            <a href="/admin/roster">Cancel</a>
            <button
              type="submit"
              className="bulk-primary"
              disabled={busy || !text.trim()}
            >
              {busy ? "Checking…" : "Review list →"}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
