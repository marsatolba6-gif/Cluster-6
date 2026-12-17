import { notFound, redirect } from "next/navigation";
import { identity } from "../../../lib/admin";
import { demoEnabled } from "../../../lib/demo.mjs";
import { tables, needs, overview } from "../../../lib/overview";
import { date } from "../../../components/ui";
import { Content } from "../content/views";
import { contentFields } from "../../../lib/content-fields.mjs";
import { Roster } from "../roster/views";
import { Shell } from "../controls";

const sections = {
  overview: "Overview",
  roster: "Roster",
  announcements: "Announcements",
  events: "Events",
  lessons: "Lessons",
  materials: "Materials",
  photos: "Photos",
  activity: "Activity",
};
const link = (k) => (k === "overview" ? "/admin" : "/admin/" + k);
function Updated({ value }) {
  return value ? (
    <time dateTime={value}>
      {date(value, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })}
    </time>
  ) : (
    <small>—</small>
  );
}
export default async function Admin({ params, searchParams }) {
  const user = await identity();
  if (!user) redirect("/admin/login");
  const { path = [] } = await params;
  const key = path[0] || "overview";
  if (!Object.hasOwn(sections, key)) notFound();
  const admin = user.role === "Admin";
  if (
    !admin &&
    (key === "activity" ||
      (key === "roster" &&
        (["new", "bulk", "edit"].includes(path[1]) || path.length > 2)))
  )
    redirect("/admin?denied=1");
  if (key !== "roster" && !Object.hasOwn(contentFields, key) && path.length > 1)
    notFound();
  const links = Object.entries(sections)
    .filter(([k]) => admin || k !== "activity")
    .map(([k, v]) => [link(k), v]);
  const query = await searchParams;
  if (key === "roster")
    return (
      <Shell
        role={user.role}
        demo={demoEnabled()}
        links={links}
        current={link(key)}
      >
        <Roster query={query} sections={path} admin={admin} />
      </Shell>
    );
  if (Object.hasOwn(contentFields, key))
    return (
      <Shell
        role={user.role}
        demo={demoEnabled()}
        links={links}
        current={link(key)}
      >
        <Content kind={key} segments={path.slice(1)} query={query} />
      </Shell>
    );
  const { stats, needs: flags } = await overview(user);
  const issues = Object.keys(needs).filter((k) => flags[k] > 0);
  const selected =
    key === "roster" ? "people" : key === "activity" ? "audit_log" : key;
  const shown = key === "overview" ? Object.keys(tables) : [selected];
  return (
    <Shell
      role={user.role}
      demo={demoEnabled()}
      links={links}
      current={link(key)}
      welcome={query.welcome === "1"}
    >
      <div className="label">Cluster 6 / {user.role}</div>
      <h1>{sections[key]}</h1>
      {query.denied && <p role="alert">Only Admins can access that area.</p>}
      {key === "overview" && (
        <section className="attention">
          <h2>Needs attention</h2>
          {issues.length ? (
            issues.map((k) => (
              <div key={k}>
                <span>{needs[k]}</span>
                <strong>{flags[k]}</strong>
              </div>
            ))
          ) : (
            <p>No outstanding items.</p>
          )}
        </section>
      )}
      <section>
        <h2>{key === "overview" ? "Records" : "Summary"}</h2>
        <div className="metric label">
          <span>Table</span>
          <span>Count</span>
          <span>Last updated</span>
        </div>
        {shown.map((k) => (
          <div className="metric" key={k}>
            <span>{tables[k]}</span>
            <strong>{stats[k].count}</strong>
            <Updated value={stats[k].last} />
          </div>
        ))}
        <p className="meta">
          Manila time · Roster includes archived people. Before audit logging
          began, dates show the latest creation or level change.
        </p>
      </section>
      {key !== "overview" && (
        <p>
          {key === "activity"
            ? "The activity feed is planned for Phase D."
            : "Editing is not available in this phase."}
        </p>
      )}
    </Shell>
  );
}
