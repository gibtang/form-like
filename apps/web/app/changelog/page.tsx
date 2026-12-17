import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { CHANGELOG_ENTRIES, formatDate, groupByMonth } from "@/lib/changelog";

export const metadata: Metadata = {
  title: "What's new at Form-like — product changelog",
  description:
    "Every update to Form-like, newest first: form features, tools, embedding, and fixes — explained in plain language.",
  alternates: { canonical: "/changelog" },
};

/**
 * /changelog (workspace launch requirement): dated, crawlable log of
 * user-visible changes, grouped by month, newest first. Content comes from
 * lib/changelog.ts; the page itself stays static and DB-free.
 */
export default function ChangelogPage() {
  const months = groupByMonth(CHANGELOG_ENTRIES);
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-10 p-6 sm:p-8">
        <header className="space-y-3">
          <h1 className="text-3xl font-bold">What&apos;s new at Form-like</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Everything that changes on Form-like lands here, newest first — new features, tools, and fixes, in plain
            language. Want to see what the fuss is about?{" "}
            <Link href="/create" className="text-[var(--accent)] hover:underline">
              Build a form
            </Link>{" "}
            in under a minute.
          </p>
        </header>
        {months.map((month) => (
          <section key={month.label} className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">{month.label}</h2>
            {month.entries.map((entry) => (
              <article
                key={`${entry.date} ${entry.title}`}
                className="space-y-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <p className="text-xs text-[var(--text-muted)]">{formatDate(entry.date)}</p>
                <h3 className="font-semibold text-[var(--text)]">{entry.title}</h3>
                <p className="text-sm text-[var(--text-muted)]">{entry.summary}</p>
                {entry.links?.length ? (
                  <p className="pt-1 text-sm">
                    {entry.links.map((link, index) => (
                      <span key={link.href}>
                        {index > 0 && " · "}
                        <Link href={link.href} className="text-[var(--accent)] hover:underline">
                          {link.label}
                        </Link>
                      </span>
                    ))}
                  </p>
                ) : null}
              </article>
            ))}
          </section>
        ))}
      </main>
      <SiteFooter />
    </div>
  );
}
