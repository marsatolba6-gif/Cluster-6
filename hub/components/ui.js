import { site } from "../config/site";
export function SectionHero({ children }) {
  return (
    <div className="hero">
      <div className="label">
        {site.name}　/　Leadership Hub　/　
        {date(new Date(), { year: "numeric" })}
      </div>
      <h1>{children}</h1>
    </div>
  );
}
export function Card({ children }) {
  return <article className="entry">{children}</article>;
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
export function Stamp({ value }) {
  return (
    <time dateTime={value}>
      {date(value, { month: "short" })} {date(value, { day: "2-digit" })}
      <span>{date(value, { year: "numeric" })}</span>
    </time>
  );
}
