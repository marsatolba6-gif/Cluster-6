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

function delimitedRows(text, delimiter) {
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
    } else if (char === delimiter || char === "\n") {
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
      throw Error("Check quotation marks in the spreadsheet rows.");
    } else if (!closed) field += char;
  }
  if (quoted) throw Error("A quoted cell is missing its closing quote.");
  rows.push([...row, field.trim()]);
  return rows.filter((cells) => cells.some(Boolean));
}

export function parseRoster(
  text,
  defaultRole,
  { mode, defaultLevel = "" } = {},
) {
  if (text.length > 100000)
    throw Error("Paste no more than 250 people at a time.");
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const source = mode === "spreadsheet" ? normalized : normalized.trim();
  const spreadsheet = mode === "spreadsheet" || (!mode && source.includes(","));
  const firstLine = source.split("\n").find((line) => line.trim());
  const hasTabs = firstLine?.replace(/"(?:[^"]|"")*"/g, "").includes("\t");
  const separator = mode === "spreadsheet" && hasTabs ? "\t" : ",";
  const rows = spreadsheet
    ? delimitedRows(source, separator)
    : source.split("\n").map((name) => [name]);
  const header = rows[0]?.map((value) => value.toLowerCase()).join(",");
  if (
    spreadsheet &&
    (header === "name,role,level" || (mode && header === "name,role"))
  )
    rows.shift();
  if (
    mode === "spreadsheet" &&
    rows.length &&
    rows.every((row) => row.length < 2)
  )
    throw Error(
      "Copy at least two columns in this order: Name, Role, then optional Level.",
    );
  const records = rows.filter((row) => row.some((value) => value.trim()));
  if (!records.length || records.length > 250)
    throw Error("Enter between 1 and 250 people.");
  const canonical = (choices, value) =>
    choices.find((choice) => choice.toLowerCase() === value.toLowerCase()) ??
    value;
  return records.map(([name, role, level, ...extra]) => {
    if (extra.length)
      throw Error(
        "Use up to three columns: Name, Role and Level. In CSV, put names with commas inside quotes.",
      );
    return {
      name: name.replace(/\s+/g, " ").trim(),
      role: canonical(
        roles,
        role ?? (mode === "spreadsheet" ? "" : defaultRole),
      ),
      level: canonical(levels, level ?? (mode === "names" ? defaultLevel : "")),
    };
  });
}
