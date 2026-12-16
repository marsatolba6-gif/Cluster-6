import { getMaterials } from "../../lib/content";
import Materials from "../../components/Materials";
import Library from "../../components/Library";

export default async function Page() {
  const materials = await getMaterials();
  return (
    <Library
      section="materials"
      chapter="I"
      count={materials.length}
      unit="resource"
      title={
        <>
          Group <em>materials.</em>
        </>
      }
    >
      <Materials materials={materials} />
    </Library>
  );
}
