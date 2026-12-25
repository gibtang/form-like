import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { MigrationConverter } from "./converter";

export const metadata: Metadata = {
  title: "Free form migration converter — move to Form-like",
  description: "Paste a Formspree, FormSubmit or Web3Forms form and convert its endpoint and hidden fields to Form-like HTML. Runs entirely in your browser.",
  alternates: { canonical: "/tools/migration-converter" },
};

export default function MigrationConverterPage() {
  return <div className="flex min-h-screen flex-col"><SiteHeader /><main className="mx-auto w-full max-w-3xl flex-1 space-y-7 p-6 sm:p-8">
    <header className="space-y-2"><h1 className="text-3xl font-bold">Form backend migration converter</h1><p className="text-sm text-[var(--text-muted)]">Paste a Formspree, FormSubmit, or Web3Forms form to convert its endpoint and hidden fields to Form-like. Conversion happens only in your browser; your pasted HTML is never uploaded or rendered as markup.</p></header>
    <MigrationConverter />
    <section className="space-y-2 text-sm"><h2 className="font-semibold">Move from a form backend</h2><p>Use your Form-like form ID and access key in the converted snippet. Provider-specific notification and spam settings may need to be configured separately in your dashboard.</p><p>Learn more in the <a className="text-[var(--accent)] hover:underline" href="/formspree-alternative">Formspree alternative</a> and <a className="text-[var(--accent)] hover:underline" href="/web3forms-alternative">Web3Forms alternative</a> guides.</p></section>
  </main><SiteFooter /></div>;
}
