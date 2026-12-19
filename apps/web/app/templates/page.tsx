import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { FORM_TEMPLATES } from "@/lib/templates";
import { TemplateLibrary } from "./template-library";

export const metadata: Metadata = {
  title: "Free HTML form templates — copy, paste, done — Form-like",
  description:
    "Working HTML form templates you can copy and paste right now — contact, RSVP, job application, bug report, and more. No signup; every template ships with its JSON Schema and works standalone.",
  alternates: { canonical: "/templates" },
};

/**
 * /templates library (issue #68): a no-signup gallery of real, working form
 * HTML. Cards link to per-template pages carrying the live demo, the
 * copy-paste HTML, and the JSON Schema. Pure data from lib/templates.ts;
 * nothing here touches the database.
 */
export default function TemplatesPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 p-6 sm:p-8">
        <header className="max-w-3xl space-y-2">
          <h1 className="text-3xl font-bold">Free HTML form templates</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Real, working form HTML you can copy and paste into any site right now — no signup. Each template targets a{" "}
            <a href="/form-backend-for-static-sites" className="text-[var(--accent)] hover:underline">
              form-like endpoint
            </a>
            , renders a live demo below, and includes its JSON Schema. Replace <code>YOUR_FORM_ID</code> and{" "}
            <code>YOUR_ACCESS_KEY</code> and submissions start landing in your dashboard.
          </p>
        </header>
        <TemplateLibrary
          templates={FORM_TEMPLATES.map(({ id, name, description, category, keywords }) => ({
            id,
            name,
            description,
            category,
            keywords,
          }))}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
