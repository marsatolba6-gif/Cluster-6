import { redirect } from "next/navigation";
import { identity } from "../../../lib/admin";
import { demoEnabled } from "../../../lib/demo.mjs";
import { Login } from "../controls";
export default async function Page({ searchParams }) {
  if (await identity()) redirect("/admin");
  const query = await searchParams;
  return (
    <section className="login">
      <a className="label" href="/">
        ← Cluster 6 / Leadership Hub
      </a>
      <h1>
        Admin <em>sign in.</em>
      </h1>
      {demoEnabled() && <span className="demo-badge">Demo data</span>}
      <p>
        Enter your approved email. Open the one-time link in this same browser
        on this device.
      </p>
      <Login
        message={
          query.error
            ? "This link expired or opened in another browser. Request a new link."
            : query.expired
              ? "Your session ended. Sign in again."
              : query.out
                ? "Signed out."
                : ""
        }
      />
    </section>
  );
}
