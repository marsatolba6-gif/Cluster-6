import { manilaDay, rosterSince } from "./roster-input.mjs";
import {
  gatheringKinds,
  gatheringStatuses,
  isException,
} from "./gatherings.mjs";

// ISO calendar days give consistent boundaries on Vercel and in Manila.
export const day = manilaDay;
const quarter = (date) => Math.ceil(Number(date.slice(5, 7)) / 3);
const pad = (number) => String(number).padStart(2, "0");
const yearOf = (date) => date.slice(0, 4);
const instant = (date) => Date.parse(date + "T00:00:00+08:00");
const oneDay = 86400000;
const offsetDay = (date, days) =>
  new Date(Date.parse(date) + days * oneDay).toISOString().slice(0, 10);
const endOfMonth = (year, month) => {
  const next = new Date(year + "-01-01");
  next.setUTCMonth(month);
  return new Date(+next - oneDay).toISOString().slice(0, 10);
};

export const quarterMetrics = [
  "New people",
  "Level moves",
  "Lessons held",
  "Materials added",
  "Events held",
];

export const quarterMetricHints = [
  "Counts roster start dates, including people later archived.",
  "Counts upward changes between assigned levels, including repeat moves.",
  "Counts lessons by their recorded date. Delivery and attendance are unverified.",
  "Counts materials by date added, regardless of downloads.",
  "Counts gatherings marked held, regardless of attendance.",
];

export function levelCounts(activePeople, levels) {
  const assigned = activePeople.filter((person) => person.level);
  return levels.map((level) =>
    assigned.length
      ? assigned.filter((person) => person.level === level).length
      : null,
  );
}
const eventDate = (event) => event.date || day(event.start);

function quarterWindow(year, q) {
  const start = year + "-" + pad(q * 3 - 2) + "-01";
  return { year, q, start, end: endOfMonth(year, q * 3) };
}

function countWindow(series, start, end) {
  return series.map(
    (days) =>
      days.filter((date) => date >= start && date <= end).length || null,
  );
}

function records({ people, history, lessons, materials }, events, levels, now) {
  const today = day(now);
  const additions = people.map(rosterSince).filter((date) => date <= today);
  const changes = history
    .filter((change) => Date.parse(change.changed_at) <= now)
    .map((change) => ({
      ...change,
      date: change.effective_date || day(change.changed_at),
    }))
    .filter((change) => change.date <= today);
  const ups = changes.filter(
    (change) =>
      levels.includes(change.from_level) &&
      levels.includes(change.to_level) &&
      levels.indexOf(change.to_level) > levels.indexOf(change.from_level),
  );
  const taught = lessons
    .filter((lesson) => lesson.lesson_date <= today)
    .sort(
      (a, b) =>
        b.lesson_date.localeCompare(a.lesson_date) || a.id.localeCompare(b.id),
    );
  const resources = materials
    .filter((material) => Date.parse(material.created_at) <= now)
    .sort(
      (a, b) =>
        b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id),
    );
  const past = events.filter(
    (event) =>
      Date.parse(event.end) <= now ||
      (isException(event) && eventDate(event) <= today),
  );
  const held = past.filter((event) => event.gathering_status === "held");
  const series = [
    additions,
    ups.map((change) => change.date),
    taught.map((lesson) => lesson.lesson_date),
    resources.map((material) => day(material.created_at)),
    held.map(eventDate),
  ];
  const years = [
    ...new Set(
      [
        ...series.flat(),
        ...changes.map((change) => change.date),
        ...events
          .map(eventDate)
          .filter((date) => yearOf(date) <= yearOf(today)),
      ].map(yearOf),
    ),
  ]
    .sort()
    .reverse();
  return {
    today,
    additions,
    changes,
    ups,
    taught,
    resources,
    past,
    held,
    series,
    years,
  };
}

// Both columns cover the same count of complete Manila calendar days.
function compareSeasons(series, year, today, selectedQuarter) {
  if (year === "0001" && selectedQuarter === 1) return null;
  const current = quarterWindow(year, selectedQuarter);
  const previous =
    selectedQuarter > 1
      ? quarterWindow(year, selectedQuarter - 1)
      : quarterWindow(String(Number(year) - 1).padStart(4, "0"), 4);
  const yesterday = offsetDay(today, -1);
  const currentEnd = current.end < yesterday ? current.end : yesterday;
  const days = Math.min(
    (instant(currentEnd) - instant(current.start)) / oneDay + 1,
    (instant(previous.end) - instant(previous.start)) / oneDay + 1,
  );
  if (days < 1) return null;
  const windows = [current, previous].map((period) => {
    const end = offsetDay(period.start, days - 1);
    return { ...period, end, counts: countWindow(series, period.start, end) };
  });
  return windows.every((period) => period.counts.some((value) => value != null))
    ? { days, current: windows[0], previous: windows[1] }
    : null;
}

function monthlyGrowth(year, today, additions, changes, ups) {
  const finalMonth = year === yearOf(today) ? Number(today.slice(5, 7)) : 12;
  const yearStart = year + "-01-01";
  const reportedMonths = new Set(
    [...additions, ...changes.map((change) => change.date)].map((date) =>
      date.slice(0, 7),
    ),
  );
  return Array.from({ length: finalMonth }, (_, index) => {
    const month = year + "-" + pad(index + 1);
    const end = endOfMonth(year, index + 1);
    const through = end < today ? end : today;
    const reported = reportedMonths.has(month);
    return {
      month,
      through,
      people: reported
        ? additions.filter((date) => date <= through).length
        : null,
      moves: reported
        ? ups.filter(
            (change) => change.date >= yearStart && change.date <= through,
          ).length
        : null,
    };
  });
}

function typical(value, earlier) {
  if (value == null || earlier.length < 2) return null;
  const average = Math.round(
    earlier.reduce((sum, n) => sum + n, 0) / earlier.length,
  );
  return { average, difference: value - average, samples: earlier.length };
}

function milestoneRecords(facts, levels, year) {
  const inYear = (date) => yearOf(date) === year;
  const baselines = facts.held.filter((event) => event.attendance != null);
  const events = facts.past.filter((event) => inYear(eventDate(event)));
  const items = [];
  const exceptions = [];
  for (const event of events) {
    const exception = isException(event);
    const attendance =
      event.gathering_status === "held" ? event.attendance : null;
    const type = gatheringKinds[event.gathering_kind] || "Event";
    const story =
      [event.location, event.description].filter(Boolean).join(" · ") ||
      "No gathering notes on file.";
    const moment = {
      key: event.id,
      date: eventDate(event),
      title: event.title,
      type,
      attendance,
      story,
      status: exception
        ? gatheringStatuses[event.gathering_status]
        : attendance == null
          ? "Unreported"
          : null,
      reason: event.status_reason,
      comparison: typical(
        attendance,
        baselines
          .filter(
            (other) =>
              other.gathering_kind === event.gathering_kind &&
              Date.parse(other.end) < Date.parse(event.start),
          )
          .map((other) => other.attendance),
      ),
    };
    (exception ? exceptions : items).push(moment);
  }
  const promotedByDay = new Map();
  for (const move of facts.ups) {
    if (!promotedByDay.has(move.date)) promotedByDay.set(move.date, []);
    promotedByDay.get(move.date).push(move);
  }
  for (const [date, changes] of promotedByDay) {
    if (!inYear(date)) continue;
    const n = changes.length;
    const story = levels
      .map((level) => [
        level,
        changes.filter((change) => change.to_level === level).length,
      ])
      .filter(([, count]) => count > 0)
      .map(([level, count]) => level + " · " + count)
      .join(" / ");
    items.push({
      key: "promotion-" + date,
      date,
      title: n === 1 ? "A level move on record" : "Level moves on record",
      type: "Promotion",
      moves: n,
      story: story + ". Repeat moves count separately.",
      comparison: typical(
        n,
        [...promotedByDay]
          .filter(([other]) => other < date)
          .map(([, moves]) => moves.length),
      ),
    });
  }
  const newest = (a, b) =>
    b.date.localeCompare(a.date) || a.key.localeCompare(b.key);
  return { items: items.sort(newest), exceptions: exceptions.sort(newest) };
}

export function report(inputs, events, levels, now, requestedYear) {
  return annualReport(
    inputs,
    events,
    levels,
    now,
    requestedYear,
    records(inputs, events, levels, now),
  );
}

function annualReport(
  inputs,
  events,
  levels,
  now,
  requestedYear,
  facts,
  selectedQuarter,
) {
  const { today, series, years, changes, ups, taught, resources, additions } =
    facts;
  const currentYear = yearOf(today);
  const year = years.includes(requestedYear)
    ? requestedYear
    : years[0] || currentYear;
  const inYear = (date) => yearOf(date) === year;
  const liveYear = currentYear === year;
  const active = inputs.people.filter((person) => person.is_active);
  const seasons = [1, 2, 3, 4].map((q) => {
    const period = quarterWindow(year, q);
    return {
      ...period,
      current: liveYear && q === quarter(today),
      counts: countWindow(
        series,
        period.start,
        period.end < today ? period.end : today,
      ),
    };
  });
  const recentSeason = seasons.findLast((season) =>
    season.counts.some((value) => value != null),
  );
  const windowEnd = liveYear ? today : year + "-12-31";
  const annual = countWindow(series, year + "-01-01", windowEnd);
  const assignedChanges = changes.filter(
    (change) => inYear(change.date) && change.from_level && change.to_level,
  );
  annual[1] = assignedChanges.length
    ? new Set(
        ups.filter((move) => inYear(move.date)).map((move) => move.person_id),
      ).size
    : null;
  return {
    today,
    year,
    years,
    liveYear,
    windowEnd,
    counts: levelCounts(active, levels),
    roles: ["Leader", "Disciple"].map((role) =>
      active.length
        ? active.filter((person) => person.role === role).length
        : null,
    ),
    total: active.length || null,
    annual,
    seasons,
    growth: monthlyGrowth(year, today, additions, changes, ups),
    comparison: compareSeasons(
      series,
      year,
      today,
      selectedQuarter ?? (liveYear ? quarter(today) : (recentSeason?.q ?? 4)),
    ),
    milestones: milestoneRecords(facts, levels, year),
    arrivals: liveYear
      ? levels.map((level) =>
          assignedChanges.length
            ? new Set(
                ups
                  .filter(
                    (move) => inYear(move.date) && move.to_level === level,
                  )
                  .map((move) => move.person_id),
              ).size
            : null,
        )
      : undefined,
    next: events.find(
      (event) =>
        !isException(event) &&
        event.gathering_status !== "held" &&
        Date.parse(event.start) >= now &&
        Date.parse(event.end) > now,
    ),
    lesson: taught.find((lesson) => inYear(lesson.lesson_date)),
    material: resources.find((material) => inYear(day(material.created_at))),
  };
}

// Read each person's timeline in effective-date order, with save time as a tie-breaker.
export function seasonReport(inputs, events, levels, now, q, requestedYear) {
  const facts = records(inputs, events, levels, now);
  const annual = annualReport(
    inputs,
    events,
    levels,
    now,
    requestedYear,
    facts,
    q,
  );
  const summary = annual.seasons[q - 1];
  const start = instant(summary.start);
  const end = instant(offsetDay(summary.end, 1)) - 1;
  const future = start > now;
  const asOf = Math.min(now, end);
  const through = day(asOf);
  const latest = new Map();
  const next = new Map();
  if (!summary.current && !future) {
    for (const change of inputs.history) {
      const saved = Date.parse(change.changed_at);
      if (saved > now) continue;
      const date = change.effective_date || day(saved);
      const order = date + "|" + new Date(saved).toISOString();
      const map = date <= through ? latest : next;
      const existing = map.get(change.person_id);
      if (
        !existing ||
        (map === latest ? order > existing.order : order < existing.order)
      )
        map.set(change.person_id, {
          order,
          level: map === latest ? change.to_level : change.from_level,
        });
    }
  }
  const historical = inputs.people
    .filter((person) => rosterSince(person) <= through)
    .map((person) => ({
      level: latest.has(person.id)
        ? latest.get(person.id).level
        : next.has(person.id)
          ? next.get(person.id).level
          : person.level,
    }));
  const ladder = future
    ? levels.map(() => null)
    : summary.current
      ? annual.counts
      : levelCounts(historical, levels);
  const within = (date) => date >= summary.start && date <= day(asOf);
  return {
    ...summary,
    years: annual.years,
    start,
    end,
    asOf,
    future,
    ladder,
    comparison: annual.comparison,
    moves: facts.changes
      .filter(
        (change) =>
          within(change.date) &&
          levels.includes(change.from_level) &&
          levels.includes(change.to_level) &&
          change.from_level !== change.to_level,
      )
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          Date.parse(b.changed_at) - Date.parse(a.changed_at),
      ),
    lessons: inputs.lessons.filter((lesson) => within(lesson.lesson_date)),
    materials: inputs.materials.filter(
      (material) =>
        Date.parse(material.created_at) >= start &&
        Date.parse(material.created_at) <= asOf,
    ),
  };
}
