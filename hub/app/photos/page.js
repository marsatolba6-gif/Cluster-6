import { getPhotos } from "../../lib/content";
import Gallery from "../../components/Gallery";
import { SectionHero } from "../../components/ui";
export default async function Page() {
  const photos = await getPhotos();
  return (
    <>
      <SectionHero count={photos.length} unit="photo">
        Cluster <em>photos.</em>
      </SectionHero>
      {photos.length ? (
        <Gallery photos={photos} />
      ) : (
        <p className="empty">No photos yet.</p>
      )}
    </>
  );
}
