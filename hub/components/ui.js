import { site } from "../config/site";
export function SectionHero({ children }) {
  return (
    <div className="pt-10 pb-7 sm:pt-16 sm:pb-10">
      <div className="flex items-center gap-3 text-xs uppercase font-bold tracking-[.2em] accent mb-3">
        <span className="w-8 h-0.5 bg-current" />
        {site.name}
      </div>
      <h1 className="text-4xl sm:text-6xl font-semibold tracking-tight">
        {children}
      </h1>
    </div>
  );
}
export function Card({ children }) {
  return <article className="panel p-5 sm:p-7">{children}</article>;
}
export function date(
  value,
  options = { month: "short", day: "numeric", year: "numeric" },
) {
  return new Date(value).toLocaleString("en-US", {
    timeZone: "Asia/Manila",
    ...options,
  });
}
