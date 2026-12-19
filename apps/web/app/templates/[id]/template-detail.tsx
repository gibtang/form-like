"use client";

import { useState } from "react";

interface TemplateDetailProps {
  name: string;
  html: string;
  schemaJson: string;
}

/**
 * Live demo + copy-HTML + schema block for a template page (issue #68). The
 * demo runs in a sandboxed iframe (allow-forms only — no scripts, opaque
 * origin) built from the exact HTML the copy button exports, so what people
 * see is what they paste.
 */
export function TemplateDetail({ name, html, schemaJson }: TemplateDetailProps) {
  const [copied, setCopied] = useState<"html" | "schema" | null>(null);

  async function copy(kind: "html" | "schema"): Promise<void> {
    try {
      await navigator.clipboard.writeText(kind === "html" ? html : schemaJson);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Live demo</h2>
          <button
            type="button"
            onClick={() => copy("html")}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white"
          >
            {copied === "html" ? "Copied!" : "Copy HTML"}
          </button>
        </div>
        <iframe
          title={`Live preview of the ${name}`}
          sandbox="allow-forms"
          srcDoc={html}
          className="h-[420px] w-full rounded-xl border border-[var(--border)] bg-white"
        />
        {copied === "html" && (
          <p role="status" className="text-sm text-green-700">
            HTML copied to your clipboard — replace YOUR_FORM_ID and YOUR_ACCESS_KEY, then paste it into your page.
          </p>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">The HTML</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Standalone — no build step, no dependencies, works in any static page.
          </p>
        </div>
        <pre
          data-testid="template-html"
          className="max-h-96 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs"
        >
          <code>{html}</code>
        </pre>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">JSON Schema</h2>
          <button
            type="button"
            onClick={() => copy("schema")}
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text)]"
          >
            {copied === "schema" ? "Copied!" : "Copy schema"}
          </button>
        </div>
        <pre
          data-testid="template-schema"
          className="max-h-96 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs"
        >
          <code>{schemaJson}</code>
        </pre>
      </section>
    </div>
  );
}
