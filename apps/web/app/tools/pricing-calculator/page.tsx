import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { PricingCalculator } from "./pricing-calculator";

export const metadata: Metadata = {
  title: "Form backend pricing calculator",
  description: "Compare what Typeform, Jotform, Tally and Form-like actually cost per month at your submission volume — free-tier caps, plan boundaries and annual billing included, prices dated.",
  alternates: { canonical: "/tools/pricing-calculator" },
};

export default function PricingCalculatorPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 p-6 sm:p-8">
        <header className="max-w-3xl space-y-2">
          <h1 className="text-3xl font-bold">Form-backend cost calculator</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Drag to your expected submissions per month and see what Typeform, Jotform, Tally and Form-like really
            charge — including which plan each volume pushes you into. Every price was read from the provider&apos;s own
            pricing page on a dated, verified stamp; nothing here is a stale copy-paste table.
          </p>
        </header>
        <PricingCalculator />
      </main>
      <SiteFooter />
    </div>
  );
}
