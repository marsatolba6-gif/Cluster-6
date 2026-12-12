import materials from "../../data/materials";
import Materials from "../../components/Materials";
import { SectionHero } from "../../components/ui";
export default function Page() {
  return (
    <>
      <SectionHero>Materials.</SectionHero>
      <Materials materials={materials} />
    </>
  );
}
