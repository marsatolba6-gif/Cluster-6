import photos from "../../data/photos";
import Gallery from "../../components/Gallery";
import { SectionHero } from "../../components/ui";
export default function Page() {
  return (
    <>
      <SectionHero>
        Cluster <em>photos.</em>
      </SectionHero>
      <Gallery photos={photos} />
    </>
  );
}
