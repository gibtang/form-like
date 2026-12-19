"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { TEMPLATE_CATEGORIES, type TemplateCategory } from "@/lib/templates";

export interface TemplateCard {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  keywords: string[];
}

/**
 * Library filter + grid for /templates (issue #68). Search matches name,
 * description, and keywords; category chips narrow the grid. Server renders
 * the full grid statically — filtering is progressive enhancement.
 */
export function TemplateLibrary({ templates }: { templates: TemplateCard[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<TemplateCategory | "All">("All");

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return templates.filter((template) => {
      if (category !== "All" && template.category !== category) return false;
      if (!needle) return true;
      return (
        template.name.toLowerCase().includes(needle) ||
        template.description.toLowerCase().includes(needle) ||
        template.keywords.some((keyword) => keyword.toLowerCase().includes(needle))
      );
    });
  }, [templates, query, category]);

  const categories: Array<TemplateCategory | "All"> = ["All", ...TEMPLATE_CATEGORIES];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="template-search" className="text-sm font-semibold">
          Search templates
        </label>
        <input
          id="template-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="e.g. RSVP, bug, contact…"
          className="w-full max-w-xs rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
        />
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
        {categories.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={category === option}
            onClick={() => setCategory(option)}
            className={`rounded-full border px-3 py-1 text-sm ${
              category === option
                ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                : "border-[var(--border)] bg-white text-[var(--text)]"
            }`}
          >
            {option}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p role="status" className="text-sm text-[var(--text-muted)]">
          No templates match that search — try a broader term like “contact” or “event”.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2" aria-live="polite">
          {visible.map((template) => (
            <li key={template.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="text-xs uppercase tracking-wide text-[var(--text-muted)]">{template.category}</p>
              <h2 className="mt-1 text-lg font-semibold">
                <Link href={`/templates/${template.id}`} className="hover:underline">
                  {template.name}
                </Link>
              </h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">{template.description}</p>
              <Link
                href={`/templates/${template.id}`}
                className="mt-3 inline-block rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white"
              >
                View &amp; copy HTML
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
