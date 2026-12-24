import { manilaDay, rosterSince } from "./roster-input.mjs";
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

export const quarterMetrics = ["New people", "Level moves"];

export const quarterMetricHints = [
  "Counts roster start dates, excluding the baseline cohort and including people later archived.",
  "Counts upward and downward changes between assigned levels.",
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

export function rosterOpening(baseline) {
  return baseline
    ? { date: baseline.baseline_date, count: new Set(baseline.person_ids).size }
    : null;
}

function records({ people, history, baseline }, levels, now) {
  const today = day(now);
  const members = new Set(baseline?.person_ids ?? []);
  const opening = rosterOpening(baseline);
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
  const series = [
    additions,
    changes
      .filter((change) => isLevelMove(change, levels))
      .map((change) => change.date),
  ];
  const years = [
    ...new Set(
      [
        ...series.flat(),
        ...(opening ? [opening.date] : []),
        ...changes.map((change) => change.date),
      ].map(yearOf),
    ),
  ]
    .sort()
    .reverse();
  return {
    today,
    opening,
    joins,
    additions,
    changes,
    ups,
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

function monthlyGrowth(year, through, { additions, changes, ups, opening }) {
  const start = year + "-01-01";
  const openingMonth = opening?.date.slice(0, 7);
  const begins = (date) => !opening || date > opening.date;
  const joins = additions.filter((date) => begins(date) && date <= through);
  const moves = ups.filter(({ date }) => begins(date) && date <= through);
  // First level assignments during the baseline import are already in Start.
  const recorded = changes.filter(
    (change) =>
      begins(change.date) &&
      change.date <= through &&
      change.from_level !== change.to_level,
  );
  const activity = [...joins, ...recorded.map((change) => change.date)];
  const datesInYear = activity.filter((date) => date >= start);
  const latest = datesInYear.reduce(
    (last, date) => (last == null || last < date ? date : last),
    null,
  );
  const monthsWithChanges = new Set(
    datesInYear.map((date) => date.slice(0, 7)),
  );
  const points = [];
  if (opening && opening.date <= through) {
    points.push({
      month: openingMonth,
      through: opening.date,
      people: opening.count,
      start: true,
    });
  }
  if (monthsWithChanges.size >= 2) {
    const first = Math.max(
      1,
      openingMonth?.slice(0, 4) === year ? Number(openingMonth.slice(5)) : 1,
    );
    const last = Number(latest.slice(5, 7));
    for (let index = first; index <= last; index++) {
      const month = year + "-" + pad(index);
      const end = endOfMonth(year, index);
      const day = end < through ? end : through;
      points.push({
        month,
        through: day,
        people: monthsWithChanges.has(month)
          ? (opening?.count ?? 0) + joins.filter((date) => date <= day).length
          : null,
      });
    }
  }
  const firstPoint = points.find((point) => point.people != null);
  const lastPoint = points.findLast((point) => point.people != null);
  const afterFirst = (date) =>
    date > firstPoint.through && date <= lastPoint.through;
  const summary =
    monthsWithChanges.size >= 2
      ? {
          first: firstPoint,
          last: lastPoint,
          joined: joins.filter(afterFirst).length,
          movedUp: new Set(
            moves
              .filter(({ date }) => afterFirst(date))
              .map(({ person_id }) => person_id),
          ).size,
        }
      : null;
  return { points, summary, latest };
}

export function report(inputs, levels, now, requestedYear) {
  return annualReport(
    inputs,
    levels,
    now,
    requestedYear,
    records(inputs, levels, now),
  );
}

function annualReport(
  inputs,
  levels,
  now,
  requestedYear,
  facts,
  selectedQuarter,
) {
  const { today, series, changes, ups, opening } = facts;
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
      future: period.start > today,
      hasRecords:
        series.some((dates) =>
          dates.some((date) => date >= period.start && date <= period.end),
        ) ||
        changes.some(
          (change) =>
            isLevelMove(change, levels) &&
            change.date >= period.start &&
            change.date <= period.end,
        ),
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
    growth: monthlyGrowth(year, windowEnd, facts),
    baseline: opening,
    comparison: compareSeasons(
      series,
      year,
      today,
      selectedQuarter ?? (liveYear ? quarter(today) : (recentSeason?.q ?? 4)),
      opening,
    ),
    promotions: ups
      .filter((move) => inYear(move.date))
      .sort(newestMove)
      .slice(0, 5),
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

export function seasonReport(inputs, levels, now, q, requestedYear) {
  const facts = records(inputs, levels, now);
  const annual = annualReport(inputs, levels, now, requestedYear, facts, q);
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
  };
}
