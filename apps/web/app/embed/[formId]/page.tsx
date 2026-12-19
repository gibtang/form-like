import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connectDb } from "@/lib/db";
import { Form, FormVersion, isGuestOwner, User, toId } from "@/lib/models";
import { isPro } from "@/lib/billing";
import { formDefinitionSchema } from "@/lib/form-schema";
import { PublicForm } from "@/app/f/[formId]/public-form";
import { EmbedAttribution } from "@/components/embed-attribution";
import { EmbedResizeReporter } from "@/components/embed-resize";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Embedded form",
  robots: { index: false, follow: false },
};

interface EmbedPageProps {
  params: Promise<{ formId: string }>;
}

/**
 * Embeddable widget page (issue #53): renders a published public form for an
 * arbitrary host page's iframe. Framing is allowed deliberately via CSP
 * frame-ancestors * (middleware.ts). Attribution renders on Free and is
 * suppressed on Pro — the badge is decided server-side from the owner's plan,
 * so the host page cannot strip it. Submission validation, quota, and
 * closed-form behavior are the same public-form contract as /f/<formId>;
 * nothing about embedding bypasses them.
 */
export default async function EmbedFormPage({ params }: EmbedPageProps) {
  const { formId } = await params;
  await connectDb();

  const form = await Form.findOne({ formId, status: { $in: ["published", "closed"] } });
  if (!form) notFound();

  // Plan snapshot decides attribution; guest owners read as Free.
  const guest = isGuestOwner(String(form.ownerId));
  const owner = guest
    ? null
    : await User.findOne({ _id: toId(String(form.ownerId)) }, { projection: { subscriptionStatus: 1, proUntil: 1 } });
  const pro = owner ? isPro(owner) : false;

  if (form.status === "closed") {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-2 p-4 text-center">
        <h1 className="text-lg font-semibold text-[var(--text)]">{form.title} is closed</h1>
        <p className="max-w-sm text-sm text-[var(--text-muted)]">
          This form has stopped accepting submissions. Check back later in case it reopens.
        </p>
        <EmbedAttribution pro={pro} />
      </main>
    );
  }

  const version = form.latestVersionId
    ? await FormVersion.findOne({ formId: form.formId, versionId: form.latestVersionId })
    : null;
  if (!version) notFound();

  const parsed = formDefinitionSchema.safeParse(version.definition);
  if (!parsed.success) notFound();

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center p-4">
      {/* Reports document height to the host page (formlike:resize handshake). */}
      <EmbedResizeReporter />
      <PublicForm formId={form.formId} versionId={version.versionId} definition={parsed.data} />
      <EmbedAttribution pro={pro} />
    </main>
  );
}
