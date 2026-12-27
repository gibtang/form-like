import type { MetadataRoute } from "next";
import { FORM_TEMPLATES } from "@/lib/templates";

/**
 * lastmod is the date a page's content last meaningfully changed (see git
 * history), never the build time — per-request `new Date()` erases freshness
 * signals (issue #55). Bump a date when the page's substance changes.
 */
const lastmod = (date: string) => new Date(`${date}T00:00:00Z`);

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.BASE_URL ?? "http://localhost:3000";
  return [
    { url: `${base}/`, lastModified: lastmod("2026-11-17"), changeFrequency: "weekly", priority: 1 },
    { url: `${base}/create`, lastModified: lastmod("2026-12-05"), changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/pricing`, lastModified: lastmod("2026-11-15"), changeFrequency: "weekly", priority: 0.8 },
    // SEO guides: related-links cross-links landed 2026-12-11 (issue #55).
    { url: `${base}/html-form-to-email`, lastModified: lastmod("2026-12-11"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/form-backend-for-static-sites`, lastModified: lastmod("2026-12-11"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/web3forms-alternative`, lastModified: lastmod("2026-12-11"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/formspree-alternative`, lastModified: lastmod("2026-12-11"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/tools/schema-converter`, lastModified: lastmod("2026-12-11"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/tools/endpoint-tester`, lastModified: lastmod("2026-12-14"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/tools/wcag-checker`, lastModified: lastmod("2026-12-18"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/tools/migration-converter`, lastModified: lastmod("2026-12-25"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/tools/pricing-calculator`, lastModified: lastmod("2026-12-25"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/tools/deliverability-checker`, lastModified: lastmod("2026-12-25"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/embed`, lastModified: lastmod("2026-12-14"), changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/sdk`, lastModified: lastmod("2026-12-19"), changeFrequency: "monthly", priority: 0.7 },
    // Template library (issue #68): gallery + one page per template.
    { url: `${base}/templates`, lastModified: lastmod("2026-12-19"), changeFrequency: "weekly", priority: 0.8 },
    ...FORM_TEMPLATES.map((template) => ({
      url: `${base}/templates/${template.id}`,
      lastModified: lastmod("2026-12-19"),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    { url: `${base}/changelog`, lastModified: lastmod("2026-12-17"), changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}/ads.txt`, lastModified: lastmod("2026-12-28"), changeFrequency: "yearly", priority: 0.3 },

    { url: `${base}/terms`, lastModified: lastmod("2026-11-15"), changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/privacy`, lastModified: lastmod("2026-11-06"), changeFrequency: "yearly", priority: 0.3 },
  ];
}
