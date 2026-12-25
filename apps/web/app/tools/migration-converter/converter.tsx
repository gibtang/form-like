"use client";

import { useState } from "react";
import { buildMigrationResult, type MigrationResult, type ParsedField } from "@/lib/tools/migration-converter";

export function MigrationConverter() {
  const [source, setSource] = useState("");
  const [result, setResult] = useState<MigrationResult | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  function convert() {
    setError("");
    setCopied(false);
    const doc = new DOMParser().parseFromString(source, "text/html");
    const form = doc.querySelector("form");
    if (!form) {
      setError("Paste the HTML for a form element to convert it.");
      setResult(null);
      return;
    }
    const fields: ParsedField[] = Array.from(form.querySelectorAll("input, textarea, select"), (element) => {
      const tag = element.tagName.toLowerCase() as ParsedField["tag"];
      const input = element as HTMLInputElement;
      return {
        tag,
        type: input.type || "text",
        name: input.name || element.getAttribute("name") || "",
        value: tag === "select" ? (element as HTMLSelectElement).value : input.value || element.textContent || "",
        required: input.required,
        placeholder: element.getAttribute("placeholder") ?? "",
      };
    }).filter((field) => field.name);
    const action = form.getAttribute("action") ?? "";
    setResult(buildMigrationResult(action, fields));
  }

  async function copy() {
    if (!result) return;
    await navigator.clipboard.writeText(result.html);
    setCopied(true);
  }

  return <div className="space-y-5">
    <label className="block space-y-2"><span className="font-semibold">Current form HTML</span><textarea value={source} onChange={(event) => setSource(event.target.value)} rows={11} spellCheck={false} className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs" placeholder={'<form action="https://formspree.io/f/…" method="POST">…</form>'} /></label>
    <button type="button" onClick={convert} className="rounded-lg bg-[var(--accent)] px-5 py-3 font-semibold text-white">Convert form</button>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {result && <section aria-live="polite" className="space-y-4 rounded-xl border border-[var(--border)] p-5">
      <h2 className="text-xl font-semibold">Detected: {result.backend}</h2>
      <div className="space-y-2"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Form-like HTML</h3><button type="button" onClick={copy} className="rounded border border-[var(--border)] px-3 py-1 text-sm">{copied ? "Copied" : "Copy HTML"}</button></div><pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">{result.html}</pre></div>
      <div className="overflow-x-auto"><table className="w-full border-collapse text-left text-sm"><thead><tr><th className="border-b border-[var(--border)] p-2">Source field</th><th className="border-b border-[var(--border)] p-2">Disposition</th><th className="border-b border-[var(--border)] p-2">What happens</th></tr></thead><tbody>{result.mappings.map((row, index) => <tr key={`${row.source}-${index}`}><td className="border-b border-[var(--border)] p-2 font-mono">{row.source}</td><td className="border-b border-[var(--border)] p-2">{row.disposition}</td><td className="border-b border-[var(--border)] p-2">{row.note}</td></tr>)}</tbody></table></div>
      <a className="text-[var(--accent)] hover:underline" href="/tools/endpoint-tester">Test a form endpoint</a>
    </section>}
  </div>;
}
