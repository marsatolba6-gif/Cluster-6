import Link from "next/link";

export default function Help({ admin }) {
  return (
    <div className="max-w-[65ch] space-y-6">
      <h1>Help</h1>
      <section className="space-y-3">
        <h2 className="text-2xl">Post and update records</h2>
        <ul className="space-y-2">
          <li>
            <Link className="accent" href="/admin/announcements">
              Announcements
            </Link>{" "}
            — Add a title, date and message. Publish it when it is ready to
            appear on the homepage.
          </li>
          <li>
            <Link className="accent" href="/admin/events">
              Events
            </Link>{" "}
            — Enter the schedule in Manila time. After the gathering, update its
            attendance status and enter the headcount if available.
          </li>
          <li>
            <Link className="accent" href="/admin/library">
              Library
            </Link>{" "}
            — Choose Lesson or Material, then attach a file or add a link. A
            lesson uses the date it was taught or scheduled.
          </li>
          <li>
            <Link className="accent" href="/admin/photos">
              Photos
            </Link>{" "}
            — Choose an album or event, then add the photos. Ask people before
            posting photos where they’re recognizable.
          </li>
        </ul>
      </section>
      {admin && (
        <section className="space-y-3">
          <h2 className="text-2xl">Manage the roster and backups</h2>
          <p>
            In{" "}
            <Link className="accent" href="/admin/roster">
              Roster
            </Link>
            , open a person’s record, choose the new level, set the effective
            date and save.
          </p>
          <p>
            In{" "}
            <Link className="accent" href="/admin">
              Overview
            </Link>
            , use
            <strong> Snapshots and backup</strong> to save the current Manila
            quarter or export a CSV ZIP. Keep the archive private and copy the
            uploaded files from Supabase Storage separately.
          </p>
          <h2 className="text-2xl">
            Invite an admin or change the viewer password
          </h2>
          <p>
            The Vercel project owner can append the new admin’s email to the
            comma-separated <code>ADMIN_EMAILS</code> setting for Production and
            redeploy. Ask the new admin to sign in and check their access before
            removing any existing admin.
          </p>
          <p>
            To rotate the shared password, update <code>HUB_PASSWORD</code> in
            Vercel and redeploy. The gate is controlled by{" "}
            <code>HUB_REQUIRE_PASSWORD</code>. Share the new password privately
            with the cluster leaders.
          </p>
        </section>
      )}
      <section className="space-y-3">
        <h2 className="text-2xl">Recover access</h2>
        <p>
          Request a fresh link from{" "}
          <Link className="accent" href="/admin/login">
            Admin sign in
          </Link>{" "}
          and use the most recent email. If you still cannot sign in, ask the
          project owner to check your allow-listed address and Supabase email
          delivery.
        </p>
      </section>
    </div>
  );
}
