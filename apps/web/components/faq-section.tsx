export interface FaqItem {
  /** Question as a searcher would phrase it. */
  q: string;
  /** Plain answer, shown under the question and mirrored into FAQPage JSON-LD. */
  a: string;
}

/**
 * Visible FAQ block + FAQPage structured data (issue #79): the questions and
 * answers render on the page, and the JSON-LD mirrors exactly that text so
 * search engines can lift it. The script must stay next to the rendered
 * questions it describes.
 */
export function FaqSection({ items }: { items: FaqItem[] }) {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
  return (
    <section className="space-y-2 text-sm">
      <h2 className="font-semibold">Frequently asked questions</h2>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      {items.map((item) => (
        <div key={item.q} className="space-y-1">
          <h3 className="font-medium">{item.q}</h3>
          <p className="text-[var(--text-muted)]">{item.a}</p>
        </div>
      ))}
    </section>
  );
}
