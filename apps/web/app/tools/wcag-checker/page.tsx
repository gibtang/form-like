import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { WcagChecker } from "./wcag-checker";

export const metadata: Metadata = {
  title: "WCAG form accessibility checker",
  description: "Paste your form's HTML and get a static WCAG issue list: missing labels, unlabeled buttons, missing fieldsets, autocomplete, and focus-order problems, each with a fix.",
  alternates: { canonical: "/tools/wcag-checker" },
};

export default function WcagCheckerPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 p-6 sm:p-8">
        <header className="max-w-3xl space-y-2">
          <h1 className="text-3xl font-bold">Check your form&apos;s WCAG accessibility</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Paste your form&apos;s HTML and get form-specific accessibility issues with WCAG success-criterion
            references and fix suggestions. Everything runs in your browser; nothing is sent to a server.
          </p>
        </header>
        <WcagChecker />
      </main>
      <SiteFooter />
    </div>
  );
}
