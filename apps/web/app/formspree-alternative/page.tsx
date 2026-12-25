import type { Metadata } from "next";
import Link from "next/link";
import { CANONICAL_ENDPOINT_SNIPPET } from "@/lib/endpoint-snippet";
import { RelatedGuides } from "@/components/related-guides";
import { FaqSection } from "@/components/faq-section";

export const metadata: Metadata = {
  title: "Formspree alternative",
  description:
    "Form-like is a Formspree alternative with a free 250 submissions/month tier, a prompt-built form builder, CSV export, and Pro at $9.99/month.",
  alternates: { canonical: "/formspree-alternative" },
};

const ROWS: [string, string, string][] = [
  ["Free tier", "50 submissions/month, 30-day archive", "250 submissions/month, hard stop, monthly reset"],
  ["First paid tier", "Personal: $15/month, 200 submissions", "Pro: $9.99/month, unlimited submissions"],
  ["File uploads", "Paid plans only (1–10 GB storage by tier)", "Pro (file name, size and type stored per submission)"],
  ["Spam protection", "reCAPTCHA + filtering on all plans; custom honeypot on Business only", "Honeypot, origin whitelist, per-form rate limit on every plan"],
  ["CSV export", "Paid plans only", "Free"],
  ["API / automation", "API from Professional ($30/month)", "JSON endpoint mode + MCP server for AI agents"],
  ["Build the form itself", "No — you write the HTML", "Yes — prompt-built, published at a stable link"],
];

const FAQS = [
  {
    q: "How do I log in to Formspree?",
    a: "Formspree's login lives at formspree.io. If you are evaluating alternatives, note that Form-like accounts are separate — you can build and publish a form at form-like.com/create without touching your existing Formspree setup.",
  },
  {
    q: "Is Form-like a free Formspree alternative?",
    a: "Yes. The free tier covers 250 submissions/month per account with dashboard, CSV export and email notifications — no credit card. Formspree's free plan covers 50 submissions/month and archives them for 30 days.",
  },
  {
    q: "What does Formspree cost compared with Form-like?",
    a: "Formspree's first paid tier (Personal) is $15/month for 200 submissions. Form-like Pro is $9.99/month for unlimited submissions and file uploads.",
  },
  {
    q: "Can I switch an existing Formspree form to Form-like?",
    a: "Yes — the HTML barely changes. Point the form's action at your Form-like endpoint URL and swap the hidden key field for formlike_key (see the snippet above). Submissions then land in your Form-like dashboard.",
  },
];

export default function FormspreeAlternativePage() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-8">
      <header>
        <h1 className="text-2xl font-bold">A Formspree alternative</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Form-like covers the same core flow as Formspree — point a static HTML form at an endpoint, receive
          submissions in a dashboard with email notifications — and adds a prompt-built form builder plus an MCP server
          for AI coding agents, at $9.99/month for unlimited submissions.
        </p>
      </header>

      <section className="space-y-2 text-sm">
        <h2 className="font-semibold">How endpoint mode looks</h2>
        <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">{CANONICAL_ENDPOINT_SNIPPET}</pre>
        <p>
          Create the form at{" "}
          <Link href="/create" className="text-[var(--accent)] hover:underline">form-like.com/create</Link>, enable
          Endpoint mode in the editor, copy the action URL + access key, paste. Plain HTML posts land on a hosted
          result page; fetch/JSON posts get machine-readable responses.
        </p>
      </section>

      <p className="text-sm">
        Switching an existing form? <Link href="/tools/migration-converter" className="text-[var(--accent)] hover:underline">Convert your Formspree HTML to Form-like</Link>.
      </p>

      <section className="space-y-2 text-sm">
        <h2 className="font-semibold">Side by side</h2>
        <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <th className="px-3 py-2">Feature</th>
                <th className="px-3 py-2">Formspree</th>
                <th className="px-3 py-2">Form-like</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([feature, fs, fl]) => (
                <tr key={feature} className="border-b border-[var(--border)] last:border-0">
                  <td className="px-3 py-2 font-medium">{feature}</td>
                  <td className="px-3 py-2 text-[var(--text-muted)]">{fs}</td>
                  <td className="px-3 py-2 text-[var(--text-muted)]">{fl}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Formspree figures from its public plans page (formspree.io/plans) as of December 2026. Form-like's file
          upload stores file metadata (name, size, type) per submission — it does not email attachments. Full details
          on the <Link href="/pricing" className="text-[var(--accent)] hover:underline">pricing page</Link>.
        </p>
        <p>
          Also weighing up{" "}
          <Link href="/web3forms-alternative" className="text-[var(--accent)] hover:underline">Web3Forms</Link>? That
          comparison covers the access-key style endpoint. If you just need a plain form that emails you, start with{" "}
          <Link href="/html-form-to-email" className="text-[var(--accent)] hover:underline">HTML form to email</Link>,
          or run your volume through the{" "}
          <Link href="/tools/pricing-calculator" className="text-[var(--accent)] hover:underline">pricing calculator</Link>{" "}
          to see real monthly costs on every provider.
        </p>
      </section>

      <section className="space-y-2 text-sm">
        <h2 className="font-semibold">What you get</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Free tier: 250 submissions/month per account, hard stop, monthly reset — no credit card</li>
          <li>Pro $9.99/month: unlimited submissions and file uploads, cancel anytime</li>
          <li>Dashboard table, per-response detail, CSV export</li>
          <li>Optional per-form email notifications, honeypot, origin whitelist, rate limiting</li>
          <li>Prompt-built forms published at stable public links (form-like.com/f/&lt;formId&gt;)</li>
        </ul>
        <p>
          Pricing details on the{" "}
          <Link href="/pricing" className="text-[var(--accent)] hover:underline">pricing page</Link>.
        </p>
      </section>

      <FaqSection items={FAQS} />

      <RelatedGuides current="/formspree-alternative" />

      <Link
        href="/create"
        className="inline-block h-10 rounded-lg bg-[var(--accent)] px-4 text-sm font-medium leading-10 text-white hover:opacity-90"
      >
        Start free — build your first form
      </Link>
    </main>
  );
}
