// RFC 5545 uses UTC for instants and folds at 75 octets, including continuation spaces.
function instant(value) {
  return new Date(value).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}
function escapeText(text) {
  return String(text)
    .replace(/([\\,;])/g, "\\$1")
    .replace(/\r\n?|\n/g, "\\n");
}
function fold(line) {
  let out = "",
    size = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}
export function calendarLink(event, now) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cluster 6//Leadership Hub//EN",
    "BEGIN:VEVENT",
    "UID:" + escapeText(event.id) + "@cluster-6.vercel.app",
    "DTSTAMP:" + instant(now),
    "DTSTART:" + instant(event.start),
  ];
  if (Date.parse(event.end) > Date.parse(event.start))
    lines.push("DTEND:" + instant(event.end));
  lines.push("SUMMARY:" + escapeText(event.title));
  if (event.location) lines.push("LOCATION:" + escapeText(event.location));
  if (event.description)
    lines.push("DESCRIPTION:" + escapeText(event.description));
  lines.push("END:VEVENT", "END:VCALENDAR", "");
  return (
    "data:text/calendar;charset=utf-8," +
    encodeURIComponent(lines.map(fold).join("\r\n"))
  );
}
