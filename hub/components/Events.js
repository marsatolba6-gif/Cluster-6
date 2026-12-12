"use client";
import { useState, useEffect } from "react";
import { CalendarDays, Clock, MapPin } from "lucide-react";
import events from "../data/events";
import { Card, date } from "./ui";
const sorted = [...events].sort(
  (a, b) => Date.parse(a.start) - Date.parse(b.start),
);
function row(e) {
  return (
    <section
      key={e.start + e.title}
      className="flex gap-4 border-t border-white/15 pt-5 mt-5"
    >
      <time
        dateTime={e.start}
        title={date(e.start)}
        className="bg-(--accent)/12 rounded-xl text-center w-15 py-2 shrink-0 self-start accent text-xs font-semibold uppercase"
      >
        {date(e.start, { month: "short" })}
        <span className="block text-2xl">
          {date(e.start, { day: "numeric" })}
        </span>
        {date(e.start, { year: "numeric" })}
      </time>
      <div>
        <h3>{e.title}</h3>
        <small className="flex flex-wrap gap-x-3 gap-y-1">
          <span className="flex items-center gap-1">
            <Clock size={14} />
            {date(e.start, { hour: "numeric", minute: "2-digit" })}
          </span>
          <span className="flex items-center gap-1">
            <MapPin size={14} />
            {e.location}
          </span>
        </small>
        <p>{e.description}</p>
      </div>
    </section>
  );
}
export default function Events() {
  const [now, set] = useState(null);
  // Check the clock in the browser so static builds never freeze the schedule.
  useEffect(() => {
    const update = () => set(Date.now());
    update();
    const timer = setInterval(update, 30000);
    return () => clearInterval(timer);
  }, []);
  const upcoming = sorted.filter((e) => Date.parse(e.end) > now),
    past = sorted.filter((e) => Date.parse(e.end) <= now).reverse();
  return (
    <Card>
      <h2>
        <CalendarDays />
        Upcoming Events
      </h2>
      {!now ? (
        <p>Loading events…</p>
      ) : (
        <>
          {upcoming.length ? upcoming.map(row) : <p>No upcoming events.</p>}
          {past.length > 0 && (
            <details className="mt-6 text-white/80">
              <summary>Past events ({past.length})</summary>
              {past.map(row)}
            </details>
          )}
        </>
      )}
    </Card>
  );
}
