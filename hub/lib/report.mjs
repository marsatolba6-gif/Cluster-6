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
  "Gatherings held",
];

export const quarterMetricHints = [
  "Counts roster start dates, excluding the baseline cohort and including people later archived.",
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
export function roleCounts(people) {
  return ["Leader", "Disciple"].map((role) =>
    people.length
      ? people.filter((person) => person.role === role).length
      : null,
  );
}

export function goalTargets(goals, year) {
  const rows = (goals ?? []).filter((goal) => goal.year === Number(year));
  return rows.length
    ? Object.fromEntries(rows.map(({ scope, target }) => [scope, target]))
    : null;
}

const eventDate = (event) => event.date || day(event.start);

function quarterWindow(year, q) {
  const start = year + "-" + pad(q * 3 - 2) + "-01";
  return { year, q, start, end: endOfMonth(year, q * 3) };
}

function countWindow(series, start, end, baseline) {
  return series.map((days, index) => {
    const count = days.filter((date) => date >= start && date <= end).length;
    return (
      count || (index === 0 && start <= end && baseline?.date <= end ? 0 : null)
    );
  });
}

function savedChanges(history, now) {
  return history
    .filter((change) => Date.parse(change.changed_at) <= now)
    .map((change) => ({
      ...change,
      date: change.effective_date || day(change.changed_at),
    }));
}

function records(
  { people, history, lessons, materials, baseline },
  events,
  levels,
  now,
) {
  const today = day(now);
  const members = new Set(baseline?.person_ids ?? []);
  const opening = baseline
    ? { date: baseline.baseline_date, count: members.size }
    : null;
  const joins = people
    .filter(({ id }) => !members.has(id))
    .map((person) => ({ id: person.id, joined: rosterSince(person) }))
    .filter(({ joined }) => joined <= today);
  const additions = joins.map(({ joined }) => joined);
  const changes = savedChanges(history, now).filter(
    (change) => change.date <= today,
  );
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
        ...(opening ? [opening.date] : []),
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
    opening,
    chartChanges: opening
      ? changes.filter(
          (change) => change.from_level || !members.has(change.person_id),
        )
      : changes,
    joins,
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
function compareSeasons(series, year, today, selectedQuarter, opening) {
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
    return {
      ...period,
      end,
      counts: countWindow(series, period.start, end, opening),
    };
  });
  return windows.every((period) => period.counts.some((value) => value != null))
    ? { days, current: windows[0], previous: windows[1] }
    : null;
}

function monthlyGrowth(year, today, additions, changes, ups, opening) {
  const finalMonth = year === yearOf(today) ? Number(today.slice(5, 7)) : 12;
  const yearStart = year + "-01-01";
  const reportedMonths = new Set(
    [...additions, ...changes.map((change) => change.date)].map((date) =>
      date.slice(0, 7),
    ),
  );
  const months = Array.from({ length: finalMonth }, (_, index) => {
    const month = year + "-" + pad(index + 1);
    const end = endOfMonth(year, index + 1);
    const through = end < today ? end : today;
    const reported = reportedMonths.has(month);
    return {
      month,
      through,
      people: reported
        ? additions.filter((date) => date <= through).length +
          (opening?.date <= through ? opening.count : 0)
        : null,
      moves: reported
        ? ups.filter(
            (change) => change.date >= yearStart && change.date <= through,
          ).length
        : null,
    };
  });
  if (!opening || yearOf(opening.date) > year) return months;
  if (yearOf(opening.date) < year) {
    return [
      {
        month: yearStart.slice(0, 7),
        through: offsetDay(yearStart, -1),
        people:
          opening.count + additions.filter((date) => date < yearStart).length,
        moves: 0,
        baseline: true,
        carried: true,
      },
      ...months,
    ];
  }
  const later = months.filter(
    ({ through, month }) =>
      through > opening.date &&
      (month !== opening.date.slice(0, 7) ||
        additions.some((date) => date >= opening.date && date <= through) ||
        changes.some(
          (change) => change.date > opening.date && change.date <= through,
        )),
  );
  return [
    {
      month: opening.date.slice(0, 7),
      through: opening.date,
      people: opening.count,
      moves: ups.filter(({ date }) => date >= yearStart && date <= opening.date)
        .length,
      baseline: true,
    },
    ...later,
  ];
}

function typical(value, earlier) {
  if (value == null || earlier.length < 2) return null;
  const average = Math.round(
    earlier.reduce((sum, n) => sum + n, 0) / earlier.length,
  );
  return { average, difference: value - average, samples: earlier.length };
}

function attendanceComparison(event, peers) {
  if (event.attendance == null || event.gathering_status !== "held")
    return null;
  const counts = peers
    .filter((other) => other.id !== event.id)
    .map((other) => other.attendance)
    .sort((a, b) => a - b);
  if (counts.length < 3) return null;
  const mid = Math.floor(counts.length / 2);
  const median =
    counts.length % 2 ? counts[mid] : (counts[mid - 1] + counts[mid]) / 2;
  return {
    median,
    difference: event.attendance - median,
    samples: counts.length,
  };
}

function milestoneRecords(facts, levels, year) {
  const inYear = (date) => yearOf(date) === year;
  const baselines = facts.held.filter(
    (event) => event.attendance != null && inYear(eventDate(event)),
  );
  const events = facts.past.filter((event) => inYear(eventDate(event)));
  const items = [];
  const exceptions = [];
  for (const event of events) {
    const exception = isException(event);
    const attendance =
      event.gathering_status === "held" ? event.attendance : null;
    const type = gatheringKinds[event.gathering_kind] || "Gathering";
    const story = event.description || "No gathering notes on file.";
    const moment = {
      key: event.id,
      date: eventDate(event),
      title: event.title,
      type,
      attendance,
      story,
      place: event.location,
      status: gatheringStatuses[event.gathering_status] ?? "Unreported",
      reason: event.status_reason,
      comparison: attendanceComparison(event, baselines),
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

function standoutRecord(seasons, ups, levels, year, through) {
  const ranked = seasons
    .filter(({ counts }) => counts[1] > 0)
    .sort((a, b) => b.counts[1] - a.counts[1] || b.q - a.q);
  const [best, runnerUp] = ranked;
  if (runnerUp && best.counts[1] > runnerUp.counts[1]) {
    return {
      value: best.counts[1],
      unit: "Upward moves",
      title: "Q" + best.q + " recorded the most upward moves",
      through,
      copy: "Quarter totals cover their recorded dates, including repeat moves.",
      href: "/seasons/q" + best.q + "?year=" + year,
    };
  }

  const first = ups
    .filter(
      (move) => yearOf(move.date) === year && move.to_level === levels.at(-1),
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (first) {
    const value = ups.filter(
      (move) => move.date === first.date && move.to_level === first.to_level,
    ).length;
    return {
      value,
      unit: value === 1 ? "Upward move" : "Upward moves",
      title:
        (value === 1 ? "First move into " : "First moves into ") +
        first.to_level +
        " on record in " +
        year,
      date: first.date,
      copy: "Counts upward moves into this level on that date. Starting assignments are excluded.",
      href: "/seasons/q" + quarter(first.date) + "?year=" + year,
    };
  }

  if (!runnerUp && !(best?.counts[1] >= 2)) return null;
  return {
    value: best.counts[1],
    unit: best.counts[1] === 1 ? "Upward move" : "Upward moves",
    title: runnerUp
      ? "Q" + best.q + " tied for the most upward moves"
      : "Q" + best.q + " put several upward moves on record",
    through,
    copy: "Quarter totals cover their recorded dates, including repeat moves.",
    href: "/seasons/q" + best.q + "?year=" + year,
  };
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
  const { today, series, changes, ups, taught, resources, additions, opening } =
    facts;
  const currentYear = yearOf(today);
  const years = [
    ...new Set([
      ...facts.years,
      ...(opening ? [currentYear] : []),
      ...(inputs.goals ?? [])
        .filter((goal) => goal.year <= Number(currentYear))
        .map((goal) => String(goal.year)),
    ]),
  ]
    .sort()
    .reverse();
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
        opening,
      ),
    };
  });
  const recentSeason = seasons.findLast((season) =>
    season.counts.some((value) => value != null),
  );
  const windowEnd = liveYear ? today : year + "-12-31";
  const annual = countWindow(series, year + "-01-01", windowEnd, opening);
  const assignedChanges = changes.filter(
    (change) => inYear(change.date) && change.from_level && change.to_level,
  );
  annual[1] = assignedChanges.length
    ? new Set(
        ups.filter((move) => inYear(move.date)).map((move) => move.person_id),
      ).size
    : null;
  const joinsThisYear = additions.filter(inYear);
  const earliestRosterStart = joinsThisYear.reduce(
    (earliest, date) => (!earliest || date < earliest ? date : earliest),
    null,
  );
  const latestRosterChange = [
    ...joinsThisYear,
    ...changes
      .filter((change) => inYear(change.date))
      .map((change) => change.date),
  ].reduce((latest, date) => (!latest || date > latest ? date : latest), null);
  const targets = goalTargets(inputs.goals, year);
  const goalRoster =
    targets &&
    (liveYear
      ? active
      : levelsAt(inputs.people, savedChanges(inputs.history, now), windowEnd));
  return {
    today,
    year,
    years,
    liveYear,
    ladderGoals: goalRoster
      ? {
          targets,
          counts: levelCounts(goalRoster, levels),
          roles: roleCounts(goalRoster),
          total: goalRoster.length || null,
          year,
          historical: !liveYear,
        }
      : null,
    windowEnd,
    counts: levelCounts(active, levels),
    roles: roleCounts(active),
    total: active.length || null,
    annual,
    seasons,
    growth: monthlyGrowth(
      year,
      today,
      additions,
      facts.chartChanges,
      ups,
      opening,
    ),
    baseline: opening,
    growthNotes: { latestRosterChange, earliestRosterStart },
    standout: standoutRecord(seasons, ups, levels, year, windowEnd),
    comparison: compareSeasons(
      series,
      year,
      today,
      selectedQuarter ?? (liveYear ? quarter(today) : (recentSeason?.q ?? 4)),
      opening,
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
    next: [...events]
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
      .find(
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

// Use effective dates first and save time to break ties within a day.
function levelsAt(people, changes, through) {
  const latest = new Map();
  const next = new Map();
  for (const change of changes) {
    const order = change.date + "|" + new Date(change.changed_at).toISOString();
    const map = change.date <= through ? latest : next;
    const existing = map.get(change.person_id);
    if (
      !existing ||
      (map === latest ? order > existing.order : order < existing.order)
    ) {
      map.set(change.person_id, {
        order,
        level: map === latest ? change.to_level : change.from_level,
      });
    }
  }
  return people
    .filter((person) => rosterSince(person) <= through)
    .map((person) => ({
      role: person.role,
      level: latest.has(person.id)
        ? latest.get(person.id).level
        : next.has(person.id)
          ? next.get(person.id).level
          : person.level,
    }));
}

function isLevelMove(change, levels) {
  return (
    levels.includes(change.from_level) &&
    levels.includes(change.to_level) &&
    change.from_level !== change.to_level
  );
}

function newestMove(a, b) {
  return (
    b.date.localeCompare(a.date) ||
    Date.parse(b.changed_at) - Date.parse(a.changed_at)
  );
}

export function rosterTimeline(
  { people, history },
  levels,
  now,
  requestedYear,
) {
  const today = day(now);
  const currentYear = yearOf(today);
  const saved = savedChanges(history, now);
  const changes = saved.filter((change) => change.date <= today);
  const joins = people.map(rosterSince).filter((date) => date <= today);
  const loggedMonths = new Set(
    [...joins, ...changes.map(({ date }) => date)].map((date) =>
      date.slice(0, 7),
    ),
  );
  const years = [...new Set([currentYear, ...[...loggedMonths].map(yearOf)])]
    .sort()
    .reverse();
  const year = years.includes(requestedYear) ? requestedYear : currentYear;
  const length = year === currentYear ? Number(today.slice(5, 7)) : 12;
  const months = Array.from({ length }, (_, index) => {
    const month = year + "-" + pad(index + 1);
    const end = endOfMonth(year, index + 1);
    const through = end < today ? end : today;
    const assigned = loggedMonths.has(month)
      ? levelsAt(people, saved, through)
      : null;
    return {
      month,
      through,
      counts:
        assigned &&
        levels.map(
          (level) => assigned.filter((person) => person.level === level).length,
        ),
    };
  });
  return {
    year,
    years,
    months,
    moves: changes
      .filter(
        (change) => yearOf(change.date) === year && isLevelMove(change, levels),
      )
      .sort(newestMove),
  };
}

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
  const ladder = future
    ? levels.map(() => null)
    : summary.current
      ? annual.counts
      : levelCounts(
          levelsAt(inputs.people, savedChanges(inputs.history, now), through),
          levels,
        );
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
    baseline: facts.opening,
    newPeople: facts.joins
      .filter(({ joined }) => within(joined))
      .sort((a, b) => a.joined.localeCompare(b.joined)),
    moves: facts.changes
      .filter((change) => within(change.date) && isLevelMove(change, levels))
      .sort(newestMove),
    lessons: inputs.lessons.filter((lesson) => within(lesson.lesson_date)),
    materials: inputs.materials.filter(
      (material) =>
        Date.parse(material.created_at) >= start &&
        Date.parse(material.created_at) <= asOf,
    ),
  };
}
