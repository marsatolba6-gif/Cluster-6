import { writeFileSync, rmSync } from "node:fs";
import { demoEnabled } from "../lib/demo.mjs";
import { day } from "../lib/report.mjs";

// No database client, keys or network access. Only this ignored fixture is writable.
const target = new URL("../.demo.json", import.meta.url);
const action = process.argv[2];
if (action === "wipe") {
  rmSync(target, { force: true });
  console.log("Removed local demo records.");
} else if (action === "build" && !demoEnabled()) {
  // A reused build workspace should never include a stale fixture.
  rmSync(target, { force: true });
} else if (demoEnabled() && ["seed", "build"].includes(action)) {
  writeFileSync(target, JSON.stringify(seed()));
  console.log("Created isolated demo records.");
} else {
  throw Error(
    "Use DEMO_DATA=true in local development or a Vercel preview only.",
  );
}

function seed() {
  const now = Date.now(),
    today = day(now);
  const [year, month] = today.split("-").map(Number);
  const days = (n) => day(now + n * 86400000);
  // First instant of each of the last twelve Manila calendar months.
  const stamp = (months, d = 1) =>
    new Date(Date.UTC(year, month - 1 - months, d, -8)).toISOString();
  const list = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  const levels = [
    "Emerging",
    "Developing",
    "Equipping",
    "Empowering",
    "Multiplying",
  ];
  const history = [];
  const people = list(24, (i) => {
    const id = "demo-person-" + i,
      role = i < 10 ? "Leader" : "Disciple";
    const n = i < 10 ? i + 1 : i - 9;
    const rank = i < 2 ? 4 : i < 5 ? 3 : i < 10 ? 2 : i < 16 ? 1 : 0;
    if (i < 12)
      history.push({
        person_id: id,
        from_level: levels[rank - 1],
        to_level: levels[rank],
        changed_at: stamp(11 - i),
      });
    return {
      id,
      name: "Sample " + role + " " + String(n).padStart(2, "0"),
      role,
      level: levels[rank],
      is_active: true,
      created_at: stamp(i < 12 ? 12 - i : 23 - i, 1),
    };
  });
  history.reverse();
  const announcements = [
    "Mentoring pairs",
    "Volunteer sign-up",
    "Group reports",
    "Reading circle",
    "Venue update",
    "Planning notes",
  ].map((title, i) => ({
    id: "demo-post-" + i,
    title: "Sample · " + title,
    date: days(-i * 4),
    important: i === 0 || i === 4,
    description: [
      "Review the new pairings before your next check-in.",
      "Choose a role for our community visit.",
      "Send your weekly notes by Friday.",
      "Bring one question from this week’s reading.",
      "Meet in the smaller room near the entrance.",
      "The planning outline is ready for review.",
    ][i],
  }));
  const events = [-220, -96, -8, 3, 10, 20].map((offset, i) => ({
    id: "demo-event-" + i,
    title:
      "Sample · " +
      [
        "Team retreat",
        "Service day",
        "Prayer circle",
        "Leaders’ dinner",
        "Mentoring workshop",
        "Group huddle",
      ][i],
    date: days(offset),
    start_time: "18:00:00",
    ends_at: days(offset) + "T20:00:00+08:00",
    location: "Sample Hall " + (i + 1),
    description: [
      "A morning of reflection.",
      "Preparing food parcels.",
      "Prayer in small groups.",
      "Share highlights over a meal.",
      "Practice listening in pairs.",
      "Plan next month’s visits.",
    ][i],
  }));
  const lessons = [
    "Listening with care",
    "Making room for questions",
    "Leading a small group",
    "A habit of prayer",
    "Learning from feedback",
    "Serving together",
    "Building trust",
    "Starting a conversation",
  ].map((title, i) => ({
    id: "demo-lesson-" + i,
    title: "Sample · " + title,
    lesson_date: day(stamp(Math.floor(i * 1.55))),
    leader_name: people[i].name,
    summary: "Discuss one way to apply this lesson this week.",
    link_url: "https://example.org/",
  }));
  const materials = [
    "Conversation prompts",
    "Weekly report",
    "Reading list",
    "Retreat outline",
    "Meeting notes",
    "Volunteer guide",
    "Prayer journal",
    "Planning sheet",
    "Group covenant",
    "Reflection guide",
  ].map((title, i) => ({
    id: "demo-material-" + i,
    title: "Sample · " + title,
    category: ["Guides", "Templates", "Reading"][i % 3],
    description: "Practice resource for a sample group session.",
    created_at: stamp(i),
    url: "https://example.org/",
  }));
  return {
    people,
    level_history: history,
    announcements,
    events,
    lessons,
    materials,
    photos: [],
  };
}
