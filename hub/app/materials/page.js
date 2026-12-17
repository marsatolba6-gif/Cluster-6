import { pageMetadata } from "../../lib/site-metadata";
import { getMaterials } from "../../lib/content";
import Materials from "../../components/Materials";
import Library from "../../components/Library";

export const metadata = pageMetadata(
  "Materials",
  "Find the guides, templates and shared resources for Cluster 6 groups.",
  "/materials",
);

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
