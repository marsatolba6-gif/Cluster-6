import Link from "next/link";
import { gatheringStatuses, isException } from "../lib/gatherings.mjs";
import { Stamp, date } from "./ui";
function row(e, past = false) {
  return (
    <article className="record scroll-mt-24" id={"event-" + e.id} key={e.id}>
      <Stamp value={e.start} />
      <div>
        <h3>{e.title}</h3>
        <small>
          {date(e.start, { hour: "numeric", minute: "2-digit" })} · {e.location}
        </small>
        {isException(e) && (
          <p>
            {gatheringStatuses[e.gathering_status]}
            {e.status_reason && " · " + e.status_reason}
          </p>
        )}
        {past &&
          !isException(e) &&
          (e.gathering_status !== "held" || e.attendance == null) && (
            <p>Attendance · Unreported</p>
          )}
        <p>{e.description}</p>
      </div>
    </article>
  );
}
export function BulletinEmpty({ kind, copy, canAdd }) {
  return (
    <div className="bulletin-empty">
      <span className="bulletin-zero" aria-hidden="true">
        00
      </span>
      <p>{copy}</p>
      {canAdd && (
        <Link
          href={"/admin/" + kind + "/new"}
          className="accent"
          prefetch={false}
        >
          Add the first one{" "}
          <span className="row-arrow" aria-hidden="true">
            →
          </span>
        </Link>
      )}
    </div>
  );
}

export function isUpcomingEvent(event, now) {
  return (
    !isException(event) &&
    event.gathering_status !== "held" &&
    Date.parse(event.end) > now
  );
}

export default function Events({ events, now, canAdd }) {
  // The layout renders per request. No client-side loading step is needed.

  const sorted = [...events].sort(
    (a, b) => Date.parse(a.start) - Date.parse(b.start),
  );
  const upcoming = sorted.filter((event) => isUpcomingEvent(event, now));
  const past = sorted
    .filter((e) => !isException(e) && Date.parse(e.end) <= now)
    .reverse();
  const exceptions = sorted.filter(isException).reverse();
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
        upcoming.map((event) => row(event))
      ) : (
        <BulletinEmpty
          kind="events"
          copy="The next gathering will appear here once it’s scheduled."
          canAdd={canAdd}
        />
      )}
      {exceptions.length > 0 && (
        <details className="past">
          <summary>Changes to gatherings ({exceptions.length})</summary>
          {exceptions.map((event) => row(event))}
        </details>
      )}
      {past.length > 0 && (
        <details className="past">
          <summary>Past ({past.length})</summary>
          {past.map((event) => row(event, true))}
        </details>
      )}
    </section>
  );
}
