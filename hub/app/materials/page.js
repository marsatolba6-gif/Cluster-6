import materials from "../../data/materials";
import Materials from "../../components/Materials";
import { SectionHero } from "../../components/ui";
export default function Page() {
  return (
    <>
      <SectionHero>
        Group <em>materials.</em>
      </SectionHero>
      <Materials materials={materials} />
    </>
  );
}
