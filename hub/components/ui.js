import { ArrowUpRight, Download } from "lucide-react";
import { site } from "../config/site";
export function SectionHero({ children, count, unit, kicker, index }) {
  return (
    <div className="hero">
      <div className="label">
        {site.name}　/　Leadership Hub　/　
        {date(new Date(), { year: "numeric" })}
      </div>
      {index && <EditorialLabel index={index}>Overview</EditorialLabel>}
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
export function EditorialLabel({ index, children }) {
  return (
    <div className="label editorial-label">
      <span aria-hidden="true">{index} /</span> {children}
    </div>
  );
}

export function ChartScaffold({ children, bars = false }) {
  return (
    <figure className="chart-scaffold">
      <svg
        viewBox="0 0 720 168"
        width={720}
        height={168}
        aria-hidden="true"
        focusable="false"
      >
        <path d="M24 12v132h672M24 101h672M24 58h672" />
        {bars ? (
          <>
            <rect x="92" y="98" width="54" height="46" />
            <rect x="210" y="80" width="54" height="64" />
            <rect x="328" y="65" width="54" height="79" />
            <rect x="446" y="46" width="54" height="98" />
            <rect x="564" y="29" width="54" height="115" />
          </>
        ) : null}
      </svg>
      <figcaption>{children}</figcaption>
    </figure>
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
