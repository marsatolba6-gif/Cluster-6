import { site } from "../config/site";
import {
  archiveDescription,
  archiveTitle,
  brandAssets,
} from "../lib/site-metadata";

export default function manifest() {
  return {
    id: "/",
    name: archiveTitle,
    short_name: site.name,
    description: archiveDescription,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: site.background,
    theme_color: site.background,
    icons: [
      {
        src: brandAssets.small,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: brandAssets.large,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
