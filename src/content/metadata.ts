import type { Metadata } from "next";
import { content, siteUrl } from "./index";

const { site } = content;

/**
 * Canonical URL and share-card tags for one page. Link previews (WhatsApp,
 * LinkedIn, X…) need absolute URLs, so the card and canonical are only emitted
 * when the site URL is known. URLs are built in full because the site may live
 * under a sub-path.
 *
 * Each page passes its own path: Next replaces `openGraph` and `alternates`
 * wholesale rather than merging them with the layout's, and a subpage that
 * kept the homepage canonical would tell Google it's a duplicate of it.
 */
export function pageMetadata({
  path,
  title,
  description,
}: {
  path: string;
  title: string;
  description: string;
}): Metadata {
  const url = siteUrl && `${siteUrl}${path}`;
  // Share card: the homepage banner (site settings, 1200×630).
  const shareImage = siteUrl && {
    url: `${siteUrl}${site.shareImage}`,
    width: 1200,
    height: 630,
    alt: site.shareImageAlt,
  };

  return {
    title,
    description,
    ...(url && { alternates: { canonical: url } }),
    openGraph: {
      type: "website",
      siteName: site.fullName,
      title,
      description,
      ...(url && { url }),
      ...(shareImage && { images: [shareImage] }),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(shareImage && { images: [shareImage.url] }),
    },
  };
}
