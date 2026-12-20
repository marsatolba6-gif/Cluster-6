export const roles = ["Leader", "Disciple"];
export const levels = [
  "Emerging",
  "Developing",
  "Equipping",
  "Empowering",
  "Multiplying",
];
const manilaCalendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function manilaDay(value = new Date()) {
  const [year, month, day] = manilaCalendar.format(new Date(value)).split("-");
  return year.padStart(4, "0") + "-" + month + "-" + day;
}

export const rosterSince = (person) =>
  person.on_roster_since || manilaDay(person.created_at);

function csv(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false,
    closed = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (char === "," || char === "\n") {
      row.push(field.trim());
      field = "";
      closed = false;
      if (char === "\n") {
        rows.push(row);
        row = [];
      }
    } else if (char === '"' && !field && !closed) {
      quoted = true;
    } else if (char === '"' || (closed && char.trim())) {
      throw Error("Check quotation marks in the CSV.");
    } else if (!closed) field += char;
  }
  if (quoted) throw Error("A quoted CSV cell is missing its closing quote.");
  rows.push([...row, field.trim()]);
  return rows.filter((cells) => cells.some(Boolean));
}

export function parseRoster(text, defaultRole) {
  if (text.length > 100000)
    throw Error("Paste no more than 250 people at a time.");
  const source = text.trim().replace(/\r\n?/g, "\n");
  const useCsv = /,/.test(source);
  const rows = useCsv ? csv(source) : source.split("\n").map((name) => [name]);
  if (
    rows[0]?.map((value) => value.toLowerCase()).join(",") === "name,role,level"
  )
    rows.shift();
  const records = rows.filter((row) => row.some((value) => value.trim()));
  if (!records.length || records.length > 250)
    throw Error("Enter between 1 and 250 people.");
  return records.map(([name, role, level, ...extra]) => {
    if (extra.length)
      throw Error(
        "Use three CSV columns. Put names with commas inside quotes.",
      );
    return {
      name: name.replace(/\s+/g, " ").trim(),
      role:
        role === undefined
          ? defaultRole
          : (roles.find(
              (value) => value.toLowerCase() === role.toLowerCase(),
            ) ?? role),
      level: !level
        ? ""
        : (levels.find(
            (value) => value.toLowerCase() === level.toLowerCase(),
          ) ?? level),
    };
  });
}
