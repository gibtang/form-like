import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { EndpointTester } from "./endpoint-tester";

export const metadata: Metadata = {
  title: "Free form endpoint tester — test form POST endpoints",
  description:
    "Send a real test submission to any form endpoint (form-like, Formspree, Web3Forms) and see status, response body, and a plain-English diagnosis — plus a copyable curl and fetch snippet.",
  alternates: { canonical: "/tools/endpoint-tester" },
};

/**
 * Free endpoint tester (issue #52): no auth, works against any POST form
 * backend. The request is proxied through /api/tools/test-submit so CORS and
 * per-form origin whitelists cannot block the test; SSRF guard + per-IP
 * daily cap live server-side.
 */
export default function EndpointTesterPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 p-6 sm:p-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold">Form endpoint tester</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Paste a form endpoint, add your access key and a couple of fields, and send a real test submission. You get
            the exact status and response body, a plain-English explanation of form-backend error codes (invalid key,
            quota, origin whitelist, closed form, rate limit), and a copy-pasteable curl or fetch snippet.
          </p>
        </header>
        <EndpointTester />
        <section className="space-y-2 text-sm">
          <h2 className="font-semibold">How it works</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>The request is sent from our servers, so browser CORS and origin whitelists don&apos;t block the test.</li>
            <li>Works with any backend that accepts POST submissions — form-like, Formspree, Web3Forms, or your own API.</li>
            <li>
              For form-like endpoints: form mode sends <code>formlike_key</code> in the body; JSON mode sends the{" "}
              <code>X-Formlike-Key</code> header. See the{" "}
              <a href="/form-backend-for-static-sites" className="text-[var(--accent)] hover:underline">
                static-site form backend guide
              </a>
              .
            </li>
            <li>Abuse basics apply: private and internal addresses are blocked, and each network gets 20 tests per day.</li>
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
