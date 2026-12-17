"use client";
export default function ErrorView({ reset }) {
  return (
    <section className="login">
      <h1>Overview unavailable</h1>
      <p>Check your connection and the Phase A database migration.</p>
      <button onClick={reset}>Retry</button>
      <a href="/">Return to Hub</a>
    </section>
  );
}
