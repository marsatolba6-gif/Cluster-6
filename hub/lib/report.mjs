// ISO calendar days give consistent boundaries on Vercel and in Manila.
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const day = (value) => calendar.format(new Date(value));
const quarter = (d) => Math.ceil(Number(d.slice(5, 7)) / 3);
export function levelCounts(activePeople, levels) {
  const assigned = activePeople.filter((p) => p.level);
  return levels.map((level) =>
    assigned.length ? assigned.filter((p) => p.level === level).length : null,
  );
}
export function report(
  { people, history, lessons, materials },
  events,
  levels,
  now,
) {
  const today = day(now),
    year = today.slice(0, 4);
  const active = people.filter((p) => p.is_active);
  const counts = levelCounts(active, levels);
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
  const past = events.filter(
    (e) => Date.parse(e.end) <= now && inYear(day(e.start)),
  );
  const series = [
    people
      .filter((p) => Date.parse(p.created_at) <= now)
      .map((p) => day(p.created_at)),
    moves,
    taught.map((l) => l.lesson_date),
    resources.map((m) => day(m.created_at)),
    past.map((event) => day(event.start)),
  ];
  const seasons = [1, 2, 3, 4].map((q) => ({
    q,
    current: q === quarter(today),
    counts: series.map(
      (days) =>
        days.filter((d) => inYear(d) && quarter(d) === q).length || null,
    ),
  }));
  // Group promotions by Manila day. Keep separate events even on the same day.
  const promotions = new Map();
  for (const move of ups) {
    const d = day(move.changed_at);
    if (!promotions.has(d)) promotions.set(d, new Map());
    const group = promotions.get(d);
    group.set(move.to_level, (group.get(move.to_level) || 0) + 1);
  }
  const moments = past.map((e) => ({
    key: e.id,
    date: day(e.start),
    type: "Event",
    title: e.title,
    story:
      [e.location, e.description].filter(Boolean).join(" · ") ||
      "No event notes on file.",
  }));
  for (const [date, group] of promotions) {
    const n = [...group.values()].reduce((a, b) => a + b, 0);
    moments.push({
      key: date,
      date,
      type: "Promotion",
      title: n === 1 ? "One level move recorded" : n + " level moves recorded",
      story:
        levels
          .filter((l) => group.has(l))
          .map((l) => l + " · " + group.get(l))
          .join(" / ") + ". Counts upward changes, including repeat moves.",
    });
  }
  const months = new Map();
  for (const moment of moments.sort((a, b) => b.date.localeCompare(a.date))) {
    const key = moment.date.slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(moment);
  }
  // Count distinct arrivals from lower levels, not net changes in headcount.
  const arrivals = levels.map((level) =>
    changes.length
      ? new Set(ups.filter((h) => h.to_level === level).map((h) => h.person_id))
          .size
      : null,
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
    months: [...months],
    arrivals,
    next: events.find(
      (e) => Date.parse(e.start) >= now && Date.parse(e.end) > now,
    ),
    lesson: taught[0],
    material: resources[0],
  };
}

// Reconstruct the last known level before the next quarter's Manila midnight.
// The first later transition's from_level can itself be null (unassigned).
export function seasonReport(inputs, events, levels, now, q) {
  const annual = report(inputs, events, levels, now);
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
