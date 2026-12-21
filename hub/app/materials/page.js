import { permanentRedirect } from "next/navigation";

export default function Page() {
  permanentRedirect("/library?kind=material");
}
