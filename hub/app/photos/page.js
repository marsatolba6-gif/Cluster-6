import { getPhotos } from "../../lib/content";
import Gallery from "../../components/Gallery";
import { SectionHero } from "../../components/ui";
export default async function Page() {
  const photos = await getPhotos();
  return (
    <>
      <SectionHero>
        Cluster <em>photos.</em>
      </SectionHero>
      {photos.length ? <Gallery photos={photos} /> : <p>No photos yet.</p>}
    </>
  );
}
