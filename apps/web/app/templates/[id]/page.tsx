import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { FORM_TEMPLATES, templateById } from "@/lib/templates";
import { TemplateDetail } from "./template-detail";

interface TemplatePageProps {
  params: Promise<{ id: string }>;
}

export function generateStaticParams(): Array<{ id: string }> {
  return FORM_TEMPLATES.map((template) => ({ id: template.id }));
}

export async function generateMetadata({ params }: TemplatePageProps): Promise<Metadata> {
  const { id } = await params;
  const template = templateById(id);
  if (!template) return {};
  return {
    title: `${template.name} — free HTML template, copy & paste — Form-like`,
    description: `${template.description} Copy the working HTML, point it at a form-like endpoint, and start collecting submissions — no signup. JSON Schema included.`,
    alternates: { canonical: `/templates/${template.id}` },
  };
}

/**
 * Per-template page (issue #68): live demo in a sandboxed iframe, the
 * copy-paste HTML, and the JSON Schema. The demo iframe uses
 * sandbox="allow-forms" so template markup renders and submits without
 * executing any script.
 */
export default async function TemplatePage({ params }: TemplatePageProps) {
  const { id } = await params;
  const template = templateById(id);
  if (!template) notFound();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 p-6 sm:p-8">
        <header className="space-y-2">
          <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">
            <Link href="/templates" className="hover:underline">
              Form templates
            </Link>{" "}
            / {template.category}
          </p>
          <h1 className="text-3xl font-bold">{template.name}</h1>
          <p className="text-sm text-[var(--text-muted)]">{template.description}</p>
        </header>

        <TemplateDetail name={template.name} html={template.html} schemaJson={JSON.stringify(template.schema, null, 2)} />

        <section className="space-y-2 text-sm">
          <h2 className="font-semibold">How to use this template</h2>
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Create a form in form-like and turn on endpoint mode — the dashboard shows the form id and access key (
              <Link href="/create" className="text-[var(--accent)] hover:underline">
                start here
              </Link>
              ).
            </li>
            <li>
              Paste this HTML into your site and replace <code>YOUR_FORM_ID</code> and <code>YOUR_ACCESS_KEY</code>.
            </li>
            <li>
              Submissions land in your dashboard; see the{" "}
              <Link href="/form-backend-for-static-sites" className="text-[var(--accent)] hover:underline">
                static-site form backend guide
              </Link>{" "}
              for CORS, origins, and limits. No account is needed to copy the template.
            </li>
          </ol>
          <p className="text-[var(--text-muted)]">
            The demo below runs in a sandboxed frame pointed at the placeholder endpoint, so submitting it shows the
            backend&apos;s placeholder-key response rather than sending anyone a real submission.
          </p>
        </section>

        <nav aria-label="More templates" className="text-sm">
          <Link href="/templates" className="text-[var(--accent)] hover:underline">
            ← All form templates
          </Link>
        </nav>
      </main>
      <SiteFooter />
    </div>
  );
}
