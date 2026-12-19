import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";

export const metadata: Metadata = {
  title: "@form-like/html — embed SDK docs — Form-like",
  description:
    "The open-source, dependency-free JavaScript SDK for embedding Form-like forms: one function call or script tag, automatic iframe resizing over postMessage, strict URL validation. Install, API reference, and runnable examples.",
  alternates: { canonical: "/sdk" },
};

const INSTALL_NPM = `npm install @form-like/html
# or
pnpm add @form-like/html`;

const QUICK_START = `import { embedForm } from "@form-like/html";

const form = embedForm({
  formId: "frm_0123456789abcdef0123456789abcdef", // from your dashboard link
  target: "#contact-form",       // any CSS selector or element
  height: 600,                   // initial height; auto-grows with the form
});

// Later, on route change / unmount:
form.destroy();`;

const SCRIPT_TAG = `<script type="module">
  import { embedForm } from "https://esm.sh/@form-like/html";
  embedForm({ formId: "frm_0123456789abcdef0123456789abcdef" });
</script>`;

const EXAMPLE_STATIC = `<!doctype html>
<html>
  <body>
    <div id="newsletter"></div>
    <script type="module">
      import { embedForm } from "https://esm.sh/@form-like/html";
      embedForm({ formId: "frm_0123456789abcdef0123456789abcdef", target: "#newsletter" });
    </script>
  </body>
</html>`;

const EXAMPLE_REACT = `"use client";
import { useEffect } from "react";
import { embedForm } from "@form-like/html";

export function ContactSection() {
  useEffect(() => {
    const form = embedForm({ formId: "frm_0123456789abcdef0123456789abcdef" });
    return () => form.destroy();
  }, []);
  return <section id="contact" />;
}`;

const EXAMPLE_NO_JS = `<iframe
  src="https://form-like.com/embed/frm_0123456789abcdef0123456789abcdef"
  width="100%"
  height="600"
  style="border:0;border-radius:12px;background:#ffffff"
  loading="lazy"
  title="Form — powered by Form-like"
></iframe>`;

const API_ROWS: Array<[string, string]> = [
  ["embedForm(options)", "Creates the iframe, mounts it, and starts auto-resizing. Returns { iframe, destroy() }."],
  ["options.formId", "Published form id (frm_…). Strictly validated — anything else throws."],
  ["options.target", "Container element or CSS selector. Defaults to document.body."],
  ["options.baseUrl", "Form-like origin. Defaults to https://form-like.com; must be https (http only for localhost)."],
  ["options.height", "Initial iframe height in px (default 600)."],
  ["options.title", "Accessible iframe title (default “Form — powered by Form-like”)."],
  ["options.autoResize", "Set false to skip the postMessage listener (default true)."],
  ["handle.destroy()", "Removes the resize listener and the iframe. Idempotent."],
  ["embedUrl(formId, options)", "Just the validated iframe src — throws on invalid form ids."],
  ["iframeSnippet(formId, options)", "The no-JS static iframe snippet as a string (same shape as the /embed page shows)."],
  ["parseResizeMessage(data)", "Parses a formlike:resize payload; returns integer height or null. Handy for custom hosts."],
];

/**
 * /sdk docs page (issue #70): install, API reference, and runnable examples
 * for the open-source @form-like/html embed SDK. Static page, DB-free; the
 * SDK itself lives in packages/html in the same repository.
 */
export default function SdkDocsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-10 p-6 sm:p-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold">
            Embed SDK — <code>@form-like/html</code>
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            A dependency-free, open-source JavaScript SDK for putting a published Form-like form on any page: one
            function call, automatic iframe resizing over <code>postMessage</code>, and strict validation of everything
            that goes into a URL. Source lives in{" "}
            <a
              href="https://github.com/gibtang/form-like/tree/main/packages/html"
              target="_blank"
              rel="noreferrer"
              className="text-[var(--accent)] hover:underline"
            >
              packages/html
            </a>{" "}
            and the package is published to npm as <code>@form-like/html</code>.
          </p>
        </header>

        <section className="space-y-3 text-sm">
          <h2 className="font-semibold">Install</h2>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
            <code>{INSTALL_NPM}</code>
          </pre>
          <p>
            No build step and zero dependencies — the package ships plain ES modules plus hand-written type
            declarations. Prefer a script tag over an installer? Load it from any npm CDN:
          </p>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
            <code>{SCRIPT_TAG}</code>
          </pre>
        </section>

        <section className="space-y-3 text-sm">
          <h2 className="font-semibold">Quick start</h2>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
            <code>{QUICK_START}</code>
          </pre>
          <p>
            The embedded form is the same published form respondents see at the public link — validation, quotas, and
            closed-form behavior all apply (see{" "}
            <Link href="/embed" className="text-[var(--accent)] hover:underline">
              the embed guide
            </Link>
            ). Unlike a fixed-height iframe, the SDK keeps the frame sized to the form as respondents progress.
          </p>
        </section>

        <section className="space-y-3 text-sm">
          <h2 className="font-semibold">API</h2>
          <ul className="space-y-2">
            {API_ROWS.map(([signature, description]) => (
              <li key={signature} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                <code className="text-xs font-semibold">{signature}</code>
                <p className="mt-1 text-[var(--text-muted)]">{description}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3 text-sm">
          <h2 className="font-semibold">How auto-resize works</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              The embedded page (hosted at <code>form-like.com/embed/&lt;formId&gt;</code>) posts{" "}
              <code>{"{ source: \"form-like\", type: \"formlike:resize\", height }"}</code> to its parent whenever its
              rendered height changes.
            </li>
            <li>
              The SDK only honors messages whose <code>event.origin</code> matches the embed origin, and only with that
              exact payload shape — foreign sources, wrong types, and non-numeric heights are ignored.
            </li>
            <li>
              Only a height number crosses the boundary; no submission or account data is ever posted. Building your own
              host? Reuse <code>parseResizeMessage</code> so your checks stay in lockstep with the SDK.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm">
          <h2 className="font-semibold">Security</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Form ids must match <code>frm_</code> + 32 hex characters (the shape the dashboard issues), so the embed
              URL can never be bent into a <code>javascript:</code> URL, another path, or injected attributes.
            </li>
            <li>Base URLs must be bare <code>https:</code> origins (<code>http:</code> is allowed only for localhost development).</li>
            <li>
              The no-JS fallback is a plain iframe — see{" "}
              <Link href="/embed" className="text-[var(--accent)] hover:underline">
                /embed
              </Link>{" "}
              for CSP and frame-ancestors notes.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm">
          <h2 className="font-semibold">Examples</h2>
          <h3 className="text-sm font-medium">Static HTML page</h3>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
            <code>{EXAMPLE_STATIC}</code>
          </pre>
          <h3 className="text-sm font-medium">React (client component)</h3>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
            <code>{EXAMPLE_REACT}</code>
          </pre>
          <h3 className="text-sm font-medium">No JavaScript — plain iframe</h3>
          <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
            <code>{EXAMPLE_NO_JS}</code>
          </pre>
          <p className="text-[var(--text-muted)]">
            More runnable examples ship in <code>packages/html/examples</code> in the repository, and the SDK&apos;s{" "}
            <a
              href="https://github.com/gibtang/form-like/tree/main/packages/html"
              target="_blank"
              rel="noreferrer"
              className="text-[var(--accent)] hover:underline"
            >
              README
            </a>{" "}
            mirrors this page.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
