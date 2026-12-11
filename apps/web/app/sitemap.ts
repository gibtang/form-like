import type { MetadataRoute } from "next";

/**
 * lastModified values are hand-maintained real content dates — never
 * `new Date()`, whose per-request timestamps erase freshness signals
 * (issue #55). Bump a page's date only when its content actually changes.
 * Sources: marketing/SEO pages landed 2026-11-17 (296093f), /create guest
 * publishing 2026-12-05 (dad75b0), /pricing and /terms 2026-11-15 (6925c5c),
 * /privacy 2026-11-06 (0e4b79a). SEO cluster pages
 * (html-form-to-email, form-backend-for-static-sites, web3forms-alternative,
 * formspree-alternative) content updated 2026-12-11 (RelatedPages cross-links).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.BASE_URL ?? "http://localhost:3000";
  return [
    { url: `${base}/`, lastModified: "2026-11-17", changeFrequency: "weekly", priority: 1 },
    { url: `${base}/create`, lastModified: "2026-12-05", changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/pricing`, lastModified: "2026-11-15", changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/html-form-to-email`, lastModified: "2026-12-11", changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/form-backend-for-static-sites`, lastModified: "2026-12-11", changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/web3forms-alternative`, lastModified: "2026-12-11", changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/formspree-alternative`, lastModified: "2026-12-11", changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/terms`, lastModified: "2026-11-15", changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/privacy`, lastModified: "2026-11-06", changeFrequency: "yearly", priority: 0.3 },
  ];
}
