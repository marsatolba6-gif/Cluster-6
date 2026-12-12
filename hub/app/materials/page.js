import { getMaterials } from "../../lib/content";
import Materials from "../../components/Materials";
import { SectionHero } from "../../components/ui";
export default async function Page() {
  const materials = await getMaterials();
  return (
    <>
      <SectionHero>
        Group <em>materials.</em>
      </SectionHero>
      {materials.length ? (
        <Materials materials={materials} />
      ) : (
        <p>No materials yet.</p>
      )}
    </>
  );
}
