// ISO calendar days give consistent boundaries on Vercel and in Manila.
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const day = (value) => calendar.format(new Date(value));
const quarter = (d) => Math.ceil(Number(d.slice(5, 7)) / 3);
export function report(
  { people, history, lessons, materials },
  events,
  levels,
  now,
) {
  const today = day(now),
    year = today.slice(0, 4);
  const active = people.filter((p) => p.is_active);
  const assigned = active.filter((p) => p.level);
  const counts = levels.map((l) =>
    assigned.length ? assigned.filter((p) => p.level === l).length : null,
  );
  const roles = ["Leader", "Disciple"].map((r) =>
    active.length ? active.filter((p) => p.role === r).length : null,
  );
  const inYear = (d) => d.startsWith(year) && d <= today;
  const changes = history.filter(
    (h) =>
      Date.parse(h.changed_at) <= now &&
      inYear(day(h.changed_at)) &&
      h.from_level &&
      h.to_level,
  );
  const ups = changes.filter(
    (h) => levels.indexOf(h.to_level) > levels.indexOf(h.from_level),
  );
  const moves = ups.map((h) => day(h.changed_at));
  const resources = materials.filter((m) => Date.parse(m.created_at) <= now);
  const taught = lessons.filter((l) => l.lesson_date <= today);
  const series = [
    people
      .filter((p) => Date.parse(p.created_at) <= now)
      .map((p) => day(p.created_at)),
    moves,
    taught.map((l) => l.lesson_date),
    resources.map((m) => day(m.created_at)),
  ];
  const seasons = [1, 2, 3, 4].map((q) => ({
    q,
    current: q === quarter(today),
    counts: series.map(
      (days) =>
        days.filter((d) => inYear(d) && quarter(d) === q).length || null,
    ),
  }));
  // Group entries by date, never by name. A promotion is a transition
  // between two assigned levels, not someone's first assignment.
  const moments = [];
  function group(days, title, metric, story) {
    const byDate = new Map();
    for (const d of days) byDate.set(d, (byDate.get(d) || 0) + 1);
    for (const [date, count] of byDate)
      moments.push({
        date,
        count,
        title: typeof title === "function" ? title(date, count) : title,
        metric,
        story: story(date),
      });
  }
  group(moves, "A step up", "Upward changes · repeat moves count", (d) =>
    levels
      .slice(1)
      .map((l) => [
        l,
        ups.filter((h) => day(h.changed_at) === d && h.to_level === l).length,
      ])
      .filter(([, n]) => n)
      .map(([l, n]) => l + " · " + n)
      .join(" / "),
  );
  const past = events.filter(
    (e) => Date.parse(e.end) <= now && inYear(day(e.start)),
  );
  group(
    past.map((e) => day(e.start)),
    (d, n) =>
      n === 1 ? past.find((e) => day(e.start) === d).title : "A day together",
    "Past events · attendance unverified",
    (d) =>
      past
        .filter((e) => day(e.start) === d)
        .map((e) =>
          [e.title, e.location, e.description].filter(Boolean).join(" · "),
        )
        .join(" / "),
  );
  return {
    today,
    year,
    counts,
    roles,
    total: active.length || null,
    // A dated lesson or elapsed event is a proxy, not verified attendance.
    annual: [
      series[0].filter(inYear).length || null,
      changes.length ? new Set(ups.map((h) => h.person_id)).size : null,
      series[2].filter(inYear).length || null,
      series[3].filter(inYear).length || null,
      past.length || null,
    ],
    seasons,
    moments: moments.sort((a, b) => b.date.localeCompare(a.date)),
    next: events.find((e) => Date.parse(e.start) >= now),
    lesson: taught[0],
    material: resources[0],
  };
}

// Reconstruct the last known level before the next quarter's Manila midnight.
// The first later transition's from_level can itself be null (unassigned).
export function seasonReport(inputs, levels, now, q) {
  const annual = report(inputs, [], levels, now);
  const summary = annual.seasons[q - 1];
  const future = q > quarter(annual.today);
  const start = Date.parse(
    annual.year +
      "-" +
      String(q * 3 - 2).padStart(2, "0") +
      "-01T00:00:00+08:00",
  );
  const end = Date.UTC(Number(annual.year), q * 3, 1) - 8 * 3600000;
  const asOf = Math.min(now, end - 1);
  const later = new Map();
  if (!summary.current && !future) {
    for (const change of inputs.history) {
      const at = Date.parse(change.changed_at);
      if (
        at >= end &&
        at <= now &&
        (!later.has(change.person_id) || later.get(change.person_id).at > at)
      ) {
        later.set(change.person_id, { at, level: change.from_level });
      }
    }
  }
  const historical = inputs.people
    .filter((p) => Date.parse(p.created_at) <= asOf)
    .map((p) => (later.has(p.id) ? later.get(p.id).level : p.level))
    .filter(Boolean);
  const ladder = summary.current
    ? annual.counts
    : levels.map((level) =>
        future || !historical.length
          ? null
          : historical.filter((l) => l === level).length,
      );
  const within = (d) => d >= day(start) && d <= day(asOf);
  return {
    ...summary,
    year: annual.year,
    start,
    end: end - 1,
    asOf,
    future,
    ladder,
    lessons: inputs.lessons.filter((l) => within(l.lesson_date)),
    materials: inputs.materials.filter(
      (m) =>
        Date.parse(m.created_at) >= start && Date.parse(m.created_at) <= asOf,
    ),
  };
}
