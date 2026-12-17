"use client";
import { useState, useEffect } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";

async function action(name, body = {}) {
  const response = await fetch("/admin/api/" + name, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hub-Action": "1" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const result = await response.json();
  return { ok: response.ok, status: response.status, message: result.message };
}
export function Login({ message }) {
  const [notice, set] = useState(message);
  const [busy, wait] = useState(false);
  const [sent, success] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const email = new FormData(e.currentTarget).get("email");
    wait(true);
    success(false);
    set("");
    try {
      const result = await action("login", { email });
      set(result.message);
      success(result.ok);
    } catch {
      set("Could not reach the Hub. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <form onSubmit={submit} method="post" action="/admin/api/login">
      <label>
        Email address
        <input
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          required
          maxLength={254}
        />
      </label>
      <p role={sent ? "status" : "alert"}>{notice}</p>
      <div className="admin-actions">
        <a href="/">Cancel</a>
        <button className="send" disabled={busy}>
          {busy
            ? "Sending…"
            : sent
              ? "Send another link"
              : "Email sign-in link →"}
        </button>
      </div>
    </form>
  );
}

export function Shell({ children, role, demo, links, current, welcome }) {
  const [fold, setFold] = useState(false),
    [open, setOpen] = useState(false);
  const [notice, setNotice] = useState(
    welcome ? "Signed in as " + role + "." : "",
  );
  useEffect(() => {
    if (!welcome) return;
    history.replaceState(history.state, "", "/admin");
    const id = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(id);
  }, [welcome]);
  useEffect(() => {
    // Only real input extends the session. No background polling.
    let last = 0,
      timer,
      pending = false;
    const exit = () => location.replace("/admin/login?expired=1");
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(exit, 43200000);
    };
    function activity(event) {
      if (event.isTrusted && !pending && Date.now() - last >= 30000) refresh();
    }
    async function refresh() {
      pending = true;
      try {
        const result = await action("session");
        if (result.ok) {
          last = Date.now();
          schedule();
        } else if (result.status === 401 || result.status === 403) exit();
      } catch {
        setNotice("Connection interrupted. Try again.");
      } finally {
        pending = false;
      }
    }
    const events = ["pointerdown", "keydown", "wheel", "touchmove"];
    for (const name of events)
      window.addEventListener(name, activity, { passive: true });
    const restore = (e) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);
    schedule();
    refresh();
    return () => {
      clearTimeout(timer);
      for (const name of events) window.removeEventListener(name, activity);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  async function logout() {
    try {
      const r = await action("logout");
      if (r.ok || r.status === 401) {
        location.replace("/admin/login?out=1");
        return;
      }
    } catch {}
    setNotice("Sign-out failed. Check your connection and retry.");
  }
  return (
    <div className={"console" + (fold ? " folded" : "")}>
      <header>
        <button
          className="mobile-menu"
          aria-expanded={open}
          aria-controls="admin-nav"
          aria-label="Navigation"
          onClick={() => setOpen(!open)}
        >
          <Menu size={20} />
        </button>
        <button
          className="desktop-menu"
          aria-expanded={!fold}
          aria-label="Toggle sidebar"
          aria-controls="admin-nav"
          onClick={() => setFold(!fold)}
        >
          {fold ? <PanelLeftOpen /> : <PanelLeftClose />}
        </button>
        <a href="/" className="back">
          Cluster 6
        </a>
        <span className={demo ? "demo-badge" : "live"}>
          {demo ? "Demo data" : "Editing live data"}
        </span>
        <button onClick={logout}>Sign out</button>
      </header>
      <nav
        id="admin-nav"
        aria-label="Administration"
        className={open ? "open" : ""}
      >
        <span className="label">{role}</span>
        {links.map(([href, name]) => (
          <a
            key={href}
            href={href}
            aria-current={current === href ? "page" : undefined}
          >
            {name}
          </a>
        ))}
        <a href="/">← View Hub</a>
      </nav>
      <div className="admin-content">
        {notice && (
          <p role="status" className="toast">
            {notice}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
