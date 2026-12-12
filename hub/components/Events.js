import events from "../data/events";
import { Stamp, date } from "./ui";
function row(e) {
  return (
    <article className="record" key={e.start + e.title}>
      <Stamp value={e.start} />
      <div>
        <h3>{e.title}</h3>
        <small>
          {date(e.start, { hour: "numeric", minute: "2-digit" })} · {e.location}
        </small>
        <p>{e.description}</p>
      </div>
    </article>
  );
}
export default function Events() {
  // The layout renders per request. No client-side loading step is needed.
  const now = Date.now();
  const sorted = [...events].sort(
    (a, b) => Date.parse(a.start) - Date.parse(b.start),
  );
  const upcoming = sorted.filter((e) => Date.parse(e.end) > now);
  const past = sorted.filter((e) => Date.parse(e.end) <= now).reverse();
  return (
    <section>
      <h2>Upcoming Events</h2>
      {upcoming.length ? upcoming.map(row) : <p>No upcoming events.</p>}
      {past.length > 0 && (
        <details className="past">
          <summary>Past ({past.length})</summary>
          {past.map(row)}
        </details>
      )}
    </section>
  );
}
