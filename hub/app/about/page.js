import Link from "next/link";
import { RosterStart, SectionHero } from "../../components/ui";
import { getRosterBaseline } from "../../lib/content";
import { rosterOpening } from "../../lib/report.mjs";
import { requiresPassword } from "../../lib/access";
import { pageMetadata } from "../../lib/site-metadata";

export const metadata = pageMetadata(
  "About",
  "How Cluster 6 records leadership growth and shares resources.",
  "/about",
);

export default async function About() {
  const baseline = rosterOpening(await getRosterBaseline());
  return (
    <>
      <SectionHero>
        About the <em>Hub.</em>
      </SectionHero>
      <div className="max-w-[65ch] space-y-7">
        <p>
          The Hub keeps Cluster 6’s leadership records, photos and shared
          resources in one place.
        </p>
        <section className="space-y-2">
          <h2 className="text-2xl">Who can see it</h2>
          <p>
            {requiresPassword()
              ? "The shared password is for Cluster 6 leaders. Names and leadership levels are visible to leaders with access."
              : "The shared password is off during setup. Anyone with the link can currently open the Hub. Names and leadership levels are intended for Cluster 6 leaders."}
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-2xl">What the numbers mean</h2>
          <p>
            The roster counts active entries by role and assigned level. The
            archive shows roster starts and level changes by Manila date. Photos
            are a reminder of our gatherings.
          </p>
          {baseline && (
            <p>
              <RosterStart opening={baseline} />
            </p>
          )}
        </section>
        <p>
          The Library is a shelf of lessons and materials for easy access. It is
          not a record of what was taught or attended.
        </p>
        <Link className="accent inline-flex min-h-11 items-center" href="/">
          ← Back to the Hub
        </Link>
      </div>
    </>
  );
}
