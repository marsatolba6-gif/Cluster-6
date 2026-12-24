const separators = "[\\s_.–—-]";
const split = new RegExp(separators + "+", "u");
const trimStart = new RegExp("^" + separators + "+", "u");
const small = new Set(["a", "an", "the", "of", "to", "in", "on", "and", "for"]);
const acronyms = new Set([
  "API",
  "ASCII",
  "CEO",
  "CFO",
  "CRM",
  "DNA",
  "FAQ",
  "GPS",
  "HTML",
  "HTTP",
  "ID",
  "IT",
  "PDF",
  "PPT",
  "PPTX",
  "SQL",
  "UI",
  "URL",
  "USA",
  "UX",
]);
const number = /^(?:(?:lesson|part)\s+)?\d{1,3}(?=$|[\s_.–—-])[\s_.–—-]*/i;

export function tidyLessonTitle(original, series, position) {
  let title = original
    .trim()
    .normalize("NFKC")
    .replace(/\.(pptx?|pdf)$/i, "");
  const prefix = series.trim().normalize("NFKC");
  for (const name of [prefix, prefix.replace(/\s+series$/i, "")]) {
    if (!name) continue;
    // A series name can be joined or split in imported filenames.
    const letters = name.split(split).join("");
    const pattern = [...letters]
      .map((char) => char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join(separators + "*");
    if (!pattern) continue;
    const matched = title.match(
      new RegExp("^" + pattern + "(?=$|" + separators + "|\\d)", "iu"),
    );
    if (matched) {
      const rest = title.slice(matched[0].length).replace(trimStart, "");
      if (
        !rest ||
        /^(?:\d|(?:lesson|part)\s+\d)/i.test(rest) ||
        /^[_.–—-]/.test(title.slice(matched[0].length))
      ) {
        title = rest;
        break;
      }
    }
  }
  title = title
    .replace(number, "")
    .replace(/[-_–—]+/g, " ")
    .trim();
  const caps = title === title.toUpperCase();
  const words = title.match(/\S+/g) || [];
  const cleaned = words
    .map((word, i) =>
      word.replace(/\p{L}[\p{L}\p{N}']*/u, (token) => {
        const lower = token.toLowerCase();
        if (small.has(lower))
          return i ? lower : lower[0].toUpperCase() + lower.slice(1);
        if (
          acronyms.has(token) ||
          (!caps && /^[A-Z][A-Z0-9]{1,7}$/.test(token)) ||
          (/^\p{Lu}\p{Ll}/u.test(token) && /\p{Lu}/u.test(token.slice(1)))
        )
          return token;
        return lower[0].toUpperCase() + lower.slice(1);
      }),
    )
    .join(" ");
  const needsTitle = !/[\p{L}\p{N}]/u.test(cleaned);
  return {
    title: needsTitle ? "Lesson " + position : cleaned.slice(0, 180).trimEnd(),
    needsTitle,
  };
}
