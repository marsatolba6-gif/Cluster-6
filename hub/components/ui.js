import { ArrowUpRight, Download } from "lucide-react";
import { site } from "../config/site";
export function SectionHero({ children, count, unit, kicker }) {
  return (
    <div className="hero">
      <div className="label">
        {site.name}　/　Leadership Hub　/　
        {date(new Date(), { year: "numeric" })}
      </div>
      {kicker && <p className="label hero-kicker">{kicker}</p>}
      <div className="title-line">
        <h1>{children}</h1>
        {count > 0 && (
          <span className="label">
            {count} {unit}
            {count === 1 ? "" : "s"}
          </span>
        )}
      </div>
    </div>
  );
}
export function Card({
  id,
  title,
  meta,
  description,
  link,
  action,
  download = false,
}) {
  return (
    <article id={id} className="entry">
      <div className="hidden lg:block">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <small>{meta}</small>
      <details className="lg:hidden">
        <summary>
          <span>{title}</span>
        </summary>
        <p>{description}</p>
      </details>
      <a className="action" href={link} download={download}>
        {action}
        <span className="sr-only"> {title}</span>
        {download ? (
          <Download size={15} aria-hidden="true" />
        ) : (
          <ArrowUpRight size={15} aria-hidden="true" />
        )}
      </a>
    </article>
  );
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
