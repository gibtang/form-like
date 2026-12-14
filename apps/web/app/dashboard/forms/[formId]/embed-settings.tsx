"use client";

import { useState } from "react";
import { embedSnippet } from "@/lib/embed";

interface EmbedSettingsProps {
  formId: string;
  origin: string;
  /** Attribution renders on Free and is suppressed on Pro (issue #53). */
  pro: boolean;
}

/**
 * Dashboard embed panel (issue #53): the copyable one-line iframe for the
 * published public form, with the attribution rule spelled out.
 */
export function EmbedSettings({ formId, origin, pro }: EmbedSettingsProps) {
  const [copied, setCopied] = useState(false);
  const snippet = embedSnippet(origin, formId);

  return (
    <div className="space-y-3 rounded-lg border border-[var(--border)] bg-white p-4" data-testid="embed-settings">
      <div>
        <p className="text-sm font-medium">Embed on your site</p>
        <p className="text-xs text-[var(--text-muted)]">
          Paste this iframe into any page to show the published form inline. Submissions land in this dashboard exactly
          like the public link.{" "}
          <a href="/embed" target="_blank" rel="noreferrer" className="text-[var(--accent)] hover:underline">
            Embed guide →
          </a>
        </p>
      </div>
      <div className="flex gap-2">
        <code
          className="flex-1 overflow-x-auto whitespace-pre rounded-lg border border-[var(--border)] px-3 py-2 text-xs"
          data-testid="embed-snippet"
        >
          {snippet}
        </code>
        <button
          type="button"
          data-testid="embed-copy"
          onClick={() => {
            navigator.clipboard.writeText(snippet);
            setCopied(true);
          }}
          className="h-9 self-start rounded-lg border border-[var(--border)] px-3 text-xs hover:bg-[var(--surface)]"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        {pro
          ? "Pro plan: embedded forms show no attribution."
          : "Free plan: embedded forms show a small “Powered by form-like” link under the form — removed on Pro."}
      </p>
    </div>
  );
}
