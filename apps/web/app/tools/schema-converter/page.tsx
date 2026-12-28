import type { Metadata } from "next";
import { auth } from "@/auth";
import { appBaseUrl } from "@/lib/app-url";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { SchemaConverter } from "./schema-converter";

export const metadata: Metadata = {
  title: "JSON Schema to form converter",
  description: "Convert JSON Schema into an editable hosted form, preview it, publish it, and export the form back as JSON Schema.",
  alternates: { canonical: "/tools/schema-converter" },
};

export default async function SchemaConverterPage() {
  const session = await auth();
  const origin = await appBaseUrl();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 p-6 sm:p-8">
        <header className="max-w-3xl space-y-2">
          <h1 className="text-3xl font-bold">Convert JSON Schema to a hosted form</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Paste a supported JSON Schema subset, preview a working form, then edit and publish it with Form-like.
            Export the form definition as JSON Schema for client-side validation or reuse.
          </p>
        </header>
        <SchemaConverter authed={!!session?.user?.id} origin={origin} />
      </main>
      <SiteFooter />
    </div>
  );
}
