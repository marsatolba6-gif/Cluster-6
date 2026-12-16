import { getMaterials } from "../../lib/content";
import Materials from "../../components/Materials";
import { SectionHero } from "../../components/ui";
export default async function Page() {
  const materials = await getMaterials();
  return (
    <>
      <SectionHero count={materials.length} unit="resource">
        Group <em>materials.</em>
      </SectionHero>
      {materials.length ? (
        <Materials materials={materials} />
      ) : (
        <p className="empty">No materials yet.</p>
      )}
    </>
  );
}
