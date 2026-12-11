import type { Metadata } from "next";

/** Hero asset used for Open Graph / Twitter cards. */
export const OG_IMAGE_PATH = "/images/form-like-hero.jpg";

/**
 * Shared metadata for public pages: a self-referencing canonical plus basic
 * Open Graph / Twitter tags (issue #55). `path` values are relative and are
 * resolved against `metadataBase` from the root layout, so they follow
 * BASE_URL in every environment.
 */
export function pageMetadata(options: {
  title: Metadata["title"];
  description: string;
  /** Path of this page; emitted as its self-referencing canonical URL. */
  path: string;
  /** Utility pages that must stay out of the index (ADR 0009). */
  noIndex?: boolean;
}): Metadata {
  const title =
    typeof options.title === "string"
      ? options.title
      : options.title && "absolute" in options.title
        ? options.title.absolute
        : undefined;
  return {
    title: options.title,
    description: options.description,
    alternates: { canonical: options.path },
    robots: options.noIndex ? { index: false, follow: true } : undefined,
    openGraph: {
      title,
      description: options.description,
      url: options.path,
      siteName: "Form-like",
      type: "website",
      images: [{ url: OG_IMAGE_PATH }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: options.description,
      images: [OG_IMAGE_PATH],
    },
  };
}

/** The four SEO landing pages share one intent cluster and cross-link each other (issue #55). */
export const SEO_CLUSTER: { href: string; label: string }[] = [
  { href: "/html-form-to-email", label: "HTML form to email" },
  { href: "/form-backend-for-static-sites", label: "Form backend for static sites" },
  { href: "/web3forms-alternative", label: "Web3Forms alternative" },
  { href: "/formspree-alternative", label: "Formspree alternative" },
];
