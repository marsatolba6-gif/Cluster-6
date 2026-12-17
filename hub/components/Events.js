import { Stamp, date } from "./ui";
function row(e) {
  return (
    <article className="record scroll-mt-24" id={"event-" + e.id} key={e.id}>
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
export default function Events({ events, now }) {
  // The layout renders per request. No client-side loading step is needed.

  const sorted = [...events].sort(
    (a, b) => Date.parse(a.start) - Date.parse(b.start),
  );
  const upcoming = sorted.filter((e) => Date.parse(e.end) > now);
  const past = sorted.filter((e) => Date.parse(e.end) <= now).reverse();
  return (
    <section id="events">
      <h2>
        Upcoming Events{" "}
        {upcoming.length > 0 && (
          <span title="Scheduled or in progress, excluding past events">
            {upcoming.length}
          </span>
        )}
      </h2>
      {upcoming.length ? (
        upcoming.map(row)
      ) : (
        <p>{past.length ? "No upcoming dates." : "No records yet"}</p>
      )}
      {past.length > 0 && (
        <details className="past">
          <summary>Past ({past.length})</summary>
          {past.map(row)}
        </details>
      )}
    </section>
  );
}
