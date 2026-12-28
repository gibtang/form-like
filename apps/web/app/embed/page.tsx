import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { embedSnippet } from "@/lib/embed";
import { CANONICAL_ENDPOINT_SNIPPET } from "@/lib/endpoint-snippet";

export const metadata: Metadata = {
  title: "Embed a form on your website",
  description:
    "Embed a Form-like form on any website with a one-line iframe: sizing, CSP and frame-ancestors notes, origin whitelist interaction, and how the free-plan attribution works.",
  alternates: { canonical: "/embed" },
};

const EXAMPLE_SNIPPET = embedSnippet("https://form-like.com", "YOUR_FORM_ID");

/**
 * /embed docs page (issue #53): how to embed, sizing, framing policy, and
 * the free-plan attribution rules.
 */
export default function EmbedDocsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 p-6 sm:p-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold">Embed a form on your website</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Put a form-like form directly on your contact page, jobs page, or event signup — one iframe line, no
            scripts, no backend. Respondents never leave your page; submissions land in your form-like dashboard.
          </p>
        </header>

        <section className="space-y-2 text-sm">
          <h2 className="font-semibold">The snippet</h2>
          <p>
            Create a form and publish it, then paste this into any HTML page, replacing <code>YOUR_FORM_ID</code> with
            the form id from your dashboard link (<code>form-like.com/f/&lt;formId&gt;</code>):
          </p>
          <pre data-testid="embed-snippet" className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
            {EXAMPLE_SNIPPET}
          </pre>
          <p>
            The embedded form is the same published form respondents see at the public link — always the latest
            published version. Adjust <code>height</code> to fit the form&apos;s length; <code>width="100%"</code>{" "}
            follows your container.
          </p>
        </section>

        <section className="space-y-2 text-sm">
          <h2 className="font-semibold">What the embedded form enforces</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>Field validation, required fields, and conditional rules behave exactly like the public page.</li>
            <li>The form&apos;s plan cap still applies — closed forms and quota-reached forms show their usual messages.</li>
            <li>Embedding does not change your per-form submission rate limits or free-plan limits.</li>
            <li>
              Prefer a plain POST endpoint instead of an iframe? Use{" "}
              <Link href="/form-backend-for-static-sites" className="text-[var(--accent)] hover:underline">
                endpoint mode
              </Link>{" "}
              — you own the markup, form-like receives the submission:
            </li>
          </ul>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">{CANONICAL_ENDPOINT_SNIPPET}</pre>
        </section>

        <section className="space-y-2 text-sm">
          <h2 className="font-semibold">Framing, CSP, and X-Frame-Options</h2>
          <p>
            The embed route (<code>/embed/&lt;formId&gt;</code>) sends <code>Content-Security-Policy: frame-ancestors
            *</code> so any host page may frame it; no <code>X-Frame-Options</code> header is set on that route. Your
            regular form pages keep default framing behavior. If your own site sets a restrictive CSP, add{" "}
            <code>frame-ancestors</code>/<code>child-src</code> allowing <code>https://form-like.com</code>.
          </p>
        </section>

        <section className="space-y-2 text-sm">
          <h2 className="font-semibold">Attribution</h2>
          <p>
            Forms on the free plan show a small &ldquo;Powered by form-like&rdquo; link under the embedded form. On Pro
            ($9.99/month) the attribution is removed. See{" "}
            <Link href="/pricing" className="text-[var(--accent)] hover:underline">pricing</Link>.
          </p>
        </section>

        <Link
          href="/create"
          className="inline-block h-10 rounded-lg bg-[var(--accent)] px-4 text-sm font-medium leading-10 text-white hover:opacity-90"
        >
          Create a form to embed
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
