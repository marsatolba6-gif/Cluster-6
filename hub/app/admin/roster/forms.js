"use client";
import { useState, useRef } from "react";
import { roles, levels, rosterSince } from "../../../lib/roster-input.mjs";

function useRosterRequest() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function request(body) {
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
  return { request, busy, error };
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

export function BulkForm() {
  const [text, setText] = useState("");
  const [defaultRole, setDefaultRole] = useState("Disciple");
  const [preview, setPreview] = useState(null);
  const { request, busy, error } = useRosterRequest();
  async function submit(event) {
    event.preventDefault();
    const action = preview ? "import" : "preview";
    const result = await request({ action, text, defaultRole });
    if (!result) {
      setPreview(null);
      return;
    }
    if (action === "import") window.location.assign("/admin/roster?saved=1");
    else setPreview(result);
  }
  const invalid = !!preview && Object.keys(preview.errors).length > 0;
  return (
    <form className="roster-form" onSubmit={submit}>
      <p>
        Paste one name per line or CSV with name, role and level. Leave the
        level blank if it hasn’t been assigned.
      </p>
      <label>
        Role for plain name lists
        <select
          value={defaultRole}
          disabled={busy}
          onChange={(event) => {
            setDefaultRole(event.target.value);
            setPreview(null);
          }}
        >
          {roles.map((role) => (
            <option key={role}>{role}</option>
          ))}
        </select>
      </label>
      <label>
        People
        <textarea
          required
          rows={8}
          maxLength={100000}
          value={text}
          readOnly={busy}
          placeholder={"name,role,level\nSample Person,Disciple,Emerging"}
          onChange={(event) => {
            setText(event.target.value);
            setPreview(null);
          }}
        />
      </label>
      {preview && (
        <section>
          <h2>Preview · {preview.rows.length}</h2>
          {invalid ? (
            <p role="alert">Correct the flagged rows, then preview again.</p>
          ) : (
            <p role="status">Review the list and confirm when ready.</p>
          )}
          <ol className="roster-history">
            {preview.rows.map((row, i) => (
              <li key={i}>
                <span>
                  {i + 1}. {row.name || "Missing name"}
                </span>
                <small>
                  {row.role || "Missing role"} · {row.level || "No level"}
                </small>
                {preview.errors[i + 1] && (
                  <p role="alert">{preview.errors[i + 1]}</p>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {!invalid && (
        <Actions busy={busy}>
          {preview ? "Confirm import →" : "Preview people →"}
        </Actions>
      )}
    </form>
  );
}
