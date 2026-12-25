import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { DeliverabilityChecker } from "./checker";

export const metadata: Metadata = {
  title: "Free email deliverability checker — SPF, DKIM and DMARC",
  description: "Check your domain's SPF, DMARC and common DKIM DNS records, get a plain-English email deliverability verdict and copyable fixes for form notification email.",
  alternates: { canonical: "/tools/deliverability-checker" },
};

export default function DeliverabilityCheckerPage() {
  return <div className="flex min-h-screen flex-col"><SiteHeader /><main className="mx-auto w-full max-w-3xl flex-1 space-y-7 p-6 sm:p-8">
    <header className="space-y-2"><h1 className="text-3xl font-bold">Email deliverability checker</h1><p className="text-sm text-[var(--text-muted)]">Check the DNS authentication records on the domain that sends your form notifications. Missing SPF, DKIM, or DMARC can cause notification email to land in spam or disappear.</p></header>
    <DeliverabilityChecker />
    <section className="space-y-2 text-sm"><h2 className="font-semibold">How to improve form notification delivery</h2><p>Use the domain configured with your email provider and publish the exact SPF and DKIM records that provider supplies. This checker probes common DKIM selectors; a missing probe is not proof that your provider has no DKIM record.</p><p>For Form-like notification setup, see <a className="text-[var(--accent)] hover:underline" href="/html-form-to-email">HTML form to email</a> and your <a className="text-[var(--accent)] hover:underline" href="/dashboard">dashboard notification settings</a>.</p></section>
  </main><SiteFooter /></div>;
}
