import { pageMetadata } from "../../../lib/site-metadata";
import { notFound, redirect } from "next/navigation";
import { identity } from "../../../lib/admin";
import { demoEnabled } from "../../../lib/demo.mjs";
import { tables, needs, overview } from "../../../lib/overview";
import { date } from "../../../components/ui";
import { Content } from "../content/views";
import { contentFields } from "../../../lib/content-fields.mjs";
import { Activity, DataQuality, SafetyTools } from "../safety/views";
import { Roster } from "../roster/views";
import GoalsAdmin from "../goals/GoalsAdmin";
import { goalsEnabled } from "../../../lib/goal-config.mjs";
import PhotosAdmin from "../photos/PhotosAdmin";
import { photoVariantsEnabled } from "../../../lib/photo-config.mjs";
import { AdminLibrary } from "../library/views";
import { libraryEnabled, uuid } from "../../../lib/library-config.mjs";
import Help from "../help/Help";
import { Shell } from "../controls";

const sections = {
  overview: "Overview",
  roster: "Roster",
  goals: "Goals",
  lessons: "Lessons",
  materials: "Materials",
  library: "Library",
  photos: "Photos",
  activity: "Activity",
  help: "Help",
};
const link = (k) => (k === "overview" ? "/admin" : "/admin/" + k);
export async function generateMetadata({ params }) {
  const { path = [] } = await params;
  const section = path[0] || "overview";
  if (!Object.hasOwn(sections, section))
    return pageMetadata(
      "Administration",
      "Manage Cluster 6 Leadership Hub records.",
      "/admin",
    );
  const action =
    path[1] === "new"
      ? "Add"
      : path[1] === "bulk"
        ? "Bulk add"
        : path[2] === "edit"
          ? "Edit"
          : path.length > 1
            ? "Record"
            : null;
  const title = (action ? action + " · " : "") + sections[section] + " admin";
  return pageMetadata(
    title,
    "Manage Cluster 6 records in the " +
      sections[section].toLowerCase() +
      " admin section.",
    link(section),
  );
}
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
  const { path = [] } = await params;
  const key = path[0] || "overview";
  if (key === "events" || key === "gatherings") redirect("/");
  const user = await identity();
  if (!user) redirect("/admin/login");
  const unified = libraryEnabled();
  if (key === "announcements") redirect("/admin");
  if (unified && ["lessons", "materials"].includes(key)) {
    const kind = key === "lessons" ? "lesson" : "material";
    if (path[1] === "new") redirect("/admin/library/new?kind=" + kind);
    if (uuid.test(path[1] || ""))
      redirect("/admin/library/" + path[1] + "/edit");
    redirect("/admin/library?kind=" + kind);
  }
  if ((key === "library" && !unified) || (key === "goals" && !goalsEnabled()))
    notFound();
  if (!Object.hasOwn(sections, key)) notFound();
  const admin = user.role === "Admin";
  if (
    !admin &&
    (["activity", "goals"].includes(key) ||
      (key === "roster" &&
        (["new", "bulk", "edit", "baseline", "tidy"].includes(path[1]) ||
          path.length > 2)))
  )
    redirect("/admin?denied=1");
  if (
    !["roster", "library"].includes(key) &&
    !Object.hasOwn(contentFields, key) &&
    path.length > 1
  )
    notFound();
  const links = Object.entries(sections)
    .filter(([k]) => admin || !["activity", "goals"].includes(k))
    .filter(([k]) => k !== "goals" || goalsEnabled())
    .filter(([k]) =>
      unified ? !["lessons", "materials"].includes(k) : k !== "library",
    )
    .map(([k, v]) => [link(k), v]);
  const query = await searchParams;
  if (key === "help")
    return (
      <Shell
        role={user.role}
        demo={demoEnabled()}
        links={links}
        current={link(key)}
      >
        <Help admin={admin} />
      </Shell>
    );
  if (key === "goals")
    return (
      <Shell
        role={user.role}
        demo={demoEnabled()}
        links={links}
        current={link(key)}
      >
        <GoalsAdmin query={query} />
      </Shell>
    );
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
  if (key === "library")
    return (
      <Shell
        role={user.role}
        demo={demoEnabled()}
        links={links}
        current={link(key)}
      >
        <AdminLibrary segments={path.slice(1)} query={query} />
      </Shell>
    );
  if (key === "photos" && photoVariantsEnabled())
    return (
      <Shell
        role={user.role}
        demo={demoEnabled()}
        links={links}
        current={link(key)}
      >
        <PhotosAdmin segments={path.slice(1)} query={query} />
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
  if (key === "activity")
    return (
      <Shell
        role={user.role}
        demo={demoEnabled()}
        links={links}
        current={link(key)}
      >
        <Activity user={user} query={query} />
      </Shell>
    );
  const { stats, needs: flags } = await overview(user);
  const issues = Object.keys(needs).filter((k) => flags[k] > 0);
  const shown = Object.keys(tables);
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
        <h2>Records</h2>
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
      <DataQuality />
      <SafetyTools user={user} />
    </Shell>
  );
}
