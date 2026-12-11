import Link from "next/link";
import { SEO_CLUSTER } from "@/lib/seo";

/**
 * Related-page cross-links for the SEO landing pages, which share one intent
 * cluster (issue #55). Renders every cluster page except the current one.
 */
export function RelatedPages({ currentHref }: { currentHref: string }) {
  const related = SEO_CLUSTER.filter((page) => page.href !== currentHref);
  return (
    <section className="space-y-2 text-sm">
      <h2 className="font-semibold">Related guides</h2>
      <ul className="list-disc space-y-1 pl-5">
        {related.map((page) => (
          <li key={page.href}>
            <Link href={page.href} className="text-[var(--accent)] hover:underline">
              {page.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
