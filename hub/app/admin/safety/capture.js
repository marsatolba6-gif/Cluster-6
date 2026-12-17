"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

export function CaptureQuarter() {
  const router = useRouter();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  async function capture() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/admin/api/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Hub-Action": "1" },
        body: "{}",
      });
      const payload = await response.json();
      if (!response.ok) throw Error(payload.message);
      const { year, quarter, active_total } = payload.snapshot;
      setError(false);
      setMessage(`Saved ${year} Q${quarter} · ${active_total} active`);
      router.refresh();
    } catch (error) {
      setError(true);
      setMessage(error.message || "Could not save the snapshot.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return (
    <>
      <button className="accent" disabled={busy} onClick={capture}>
        {busy ? "Saving…" : "Save quarter snapshot"}
      </button>
      {message && (
        <p className={error ? "" : "toast"} role={error ? "alert" : "status"}>
          {message}
        </p>
      )}
    </>
  );
}
