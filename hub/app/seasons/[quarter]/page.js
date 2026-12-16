import { notFound } from "next/navigation";
import Link from "next/link";
import { SectionHero } from "../../../components/ui";
export default async function Season({ params }) {
  const { quarter } = await params;
  if (!/^q[1-4]$/.test(quarter)) notFound();
  return (
    <>
      <SectionHero>
        {quarter.toUpperCase()} <em>season.</em>
      </SectionHero>
      <p className="empty">Coming soon</p>
      <Link href="/#seasons" className="action">
        ← Back to seasons
      </Link>
    </>
  );
}
