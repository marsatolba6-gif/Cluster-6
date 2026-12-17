import { site } from "../config/site";

export const archiveTitle = site.name + " Leadership Hub";
export const archiveDescription =
  "Follow the Cluster 6 leadership year through roster records, gatherings, lessons and shared resources.";

export const brandAssets = {
  share: "/brand/share.png",
  favicon: "/favicon.ico",
  apple: "/brand/apple-touch-icon.png",
  small: "/brand/icon-192.png",
  large: "/brand/icon-512.png",
  manifest: "/manifest.webmanifest",
};

export function pageMetadata(section, description, path) {
  const title = section ? section + " · " + site.name : archiveTitle;
  const image = {
    url: brandAssets.share,
    width: 1200,
    height: 630,
    alt: "Cluster 6 Leadership Hub with the blue bars mark",
  };
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      type: "website",
      siteName: archiveTitle,
      title,
      description,
      images: [image],
      ...(path ? { url: path } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
