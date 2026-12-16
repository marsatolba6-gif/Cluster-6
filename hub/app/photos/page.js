import { getPhotos } from "../../lib/content";
import Gallery from "../../components/Gallery";
import Library from "../../components/Library";

export default async function Page() {
  const photos = await getPhotos();
  return (
    <Library
      section="photos"
      chapter="III"
      count={photos.length}
      unit="photo"
      title={
        <>
          Cluster <em>photos.</em>
        </>
      }
    >
      <Gallery photos={photos} />
    </Library>
  );
}
