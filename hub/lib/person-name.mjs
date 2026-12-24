const particles = new Set([
  "al",
  "bin",
  "da",
  "das",
  "de",
  "del",
  "dela",
  "di",
  "do",
  "dos",
  "du",
  "el",
  "la",
  "las",
  "le",
  "los",
  "van",
  "von",
  "y",
]);
const suffixes = new Set(["ii", "iii", "iv", "vi"]);

export function tidyPersonName(name) {
  return name
    .trim()
    .replace(/\s+/gu, " ")
    .split(" ")
    .map((part, index) => {
      const lower = part.toLowerCase();
      if (lower === "dis-ag") return "Dis-ag";
      if (index && particles.has(lower)) return lower;
      if (suffixes.has(lower.replace(/\.$/, ""))) return part.toUpperCase();
      return part.replace(/\p{L}+/gu, (word) => {
        if (word !== word.toLowerCase() && word !== word.toUpperCase())
          return word[0].toUpperCase() + word.slice(1);
        const lower = word.toLowerCase();
        return lower[0].toUpperCase() + lower.slice(1);
      });
    })
    .join(" ");
}
