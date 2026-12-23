import { libraryLink, maxLibraryUpload } from "./library-config.mjs";

export const maxBatchLessons = 100;
export const lessonAccept = ".pptx,.ppt,.pdf";

const extension = (name) => name.split(".").at(-1).toLowerCase();
const baseName = (name) =>
  name.replace(/\.(pptx?|pdf)$/i, "").normalize("NFKC");
const pairingKey = (name) =>
  baseName(name)
    .toLowerCase()
    .replace(/[_.\s-]+/g, " ")
    .trim();

export function lessonName(name, seriesTitle) {
  let title = baseName(name).replace(/_/g, " ").replace(/\s+/g, " ").trim();
  const prefix = seriesTitle.replace(/\s+series$/i, "").trim();
  if (prefix && title.toLowerCase().startsWith(prefix.toLowerCase())) {
    const rest = title.slice(prefix.length);
    if (/^[ .–-]+\d/.test(rest)) title = rest.replace(/^[ .–-]+/, "");
  }
  const numbered =
    title.match(/^(?:(?:lesson|part)\s+)?(\d{1,3})(?:[ .–-]+|$)(.*)$/i) ||
    title.match(/^.+?\s+(\d{1,3})\s*[.–-]\s*(.+)$/);
  if (numbered) title = numbered[2] || "Lesson " + Number(numbered[1]);
  if (title && title === title.toLowerCase())
    title = title.replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase());
  return {
    title: title.slice(0, 180),
    number: numbered ? Number(numbered[1]) : null,
  };
}

const planned = (today, row) => ({
  id: crypto.randomUUID(),
  date: today,
  ...row,
});

export function fileProblem(file, accept = ["pptx", "ppt", "pdf"]) {
  if (!accept.includes(extension(file.name)))
    return "choose a PowerPoint or PDF";
  if (!file.size) return "file is empty";
  if (file.size > maxLibraryUpload) return "file is larger than 25 MB";
  return "";
}

export async function fileFingerprint(file) {
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function draftFiles(files, title, today) {
  const warnings = [];
  const known = new Map();
  const groups = new Map();
  for (const file of files) {
    const problem = fileProblem(file);
    if (problem) {
      warnings.push(file.name + " · " + problem + ".");
      continue;
    }
    const fingerprint = await fileFingerprint(file);
    if (known.has(fingerprint)) {
      warnings.push(
        file.name + " · same file as " + known.get(fingerprint) + ".",
      );
      continue;
    }
    known.set(fingerprint, file.name);
    const key = pairingKey(file.name);
    if (!groups.has(key)) groups.set(key, { decks: [], pdfs: [] });
    const group = groups.get(key);
    (extension(file.name) === "pdf" ? group.pdfs : group.decks).push({
      file,
      fingerprint,
    });
  }
  const items = [];
  for (const { decks, pdfs } of groups.values()) {
    const preview = decks.length === 1 && pdfs.length === 1 ? pdfs[0] : null;
    if (decks.length && pdfs.length && !preview)
      warnings.push(
        "Multiple files match " +
          (decks[0]?.file.name ?? pdfs[0].file.name) +
          ". Review these rows before saving.",
      );
    for (const primary of preview ? decks : [...decks, ...pdfs]) {
      items.push(
        planned(today, {
          ...lessonName(primary.file.name, title),
          ...primary,
          preview: primary === decks[0] ? preview?.file : null,
          previewFingerprint:
            primary === decks[0] ? preview?.fingerprint : null,
          url: "",
        }),
      );
    }
  }
  items.sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity));
  return { items, warnings };
}

export function draftLinks(text, today, startOrder) {
  const items = [],
    warnings = [],
    known = new Set();
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const split = line.indexOf("|");
    const title = split < 0 ? "" : line.slice(0, split).trim();
    const link = libraryLink(split < 0 ? line : line.slice(split + 1).trim());
    if (!link || known.has(link.url)) {
      warnings.push(
        "Line " +
          (index + 1) +
          (link ? " · duplicate link." : " · enter a valid HTTPS link."),
      );
      continue;
    }
    known.add(link.url);
    items.push(
      planned(today, {
        title: title.slice(0, 180) || "Lesson " + (startOrder + items.length),
        url: link.url,
      }),
    );
  }
  return { items, warnings };
}

export function lessonDates(start, interval, weekday, count) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
    !Number.isInteger(interval) ||
    interval < 1 ||
    interval > 365
  )
    return [];
  const first = new Date(start + "T00:00:00Z");
  if (!Number.isFinite(+first) || first.toISOString().slice(0, 10) !== start)
    return [];
  const offset =
    weekday === "" ? 0 : (Number(weekday) - first.getUTCDay() + 7) % 7;
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(first);
    date.setUTCDate(first.getUTCDate() + offset + i * interval);
    return date.toISOString().slice(0, 10);
  });
}
