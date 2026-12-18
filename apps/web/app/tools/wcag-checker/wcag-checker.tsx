"use client";

import { useMemo, useState } from "react";
import { auditFormHtml, WCAG_INPUT_LIMIT, type WcagAuditResult } from "@/lib/tools/wcag-checker";

const SEVERITY_STYLES: Record<string, string> = {
  critical: "bg-red-100 text-red-800 border-red-300",
  serious: "bg-orange-100 text-orange-800 border-orange-300",
  moderate: "bg-yellow-100 text-yellow-800 border-yellow-300",
};

export function WcagChecker() {
  const [html, setHtml] = useState("");
  const [result, setResult] = useState<WcagAuditResult | null>(null);

  const summary = useMemo(() => {
    if (!result) return null;
    const bySeverity: Record<string, number> = { critical: 0, serious: 0, moderate: 0 };
    for (const finding of result.findings) {
      bySeverity[finding.severity] = (bySeverity[finding.severity] ?? 0) + 1;
    }
    return bySeverity;
  }, [result]);

  function check(): void {
    setResult(auditFormHtml(html));
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <label htmlFor="form-html-input" className="block text-sm font-semibold">Form HTML</label>
        <textarea
          id="form-html-input"
          value={html}
          onChange={(event) => setHtml(event.target.value)}
          spellCheck={false}
          placeholder="<form>&#10;  <input type=&quot;text&quot; name=&quot;email&quot;>&#10;  <button>Send</button>&#10;</form>"
          className="min-h-80 w-full rounded-lg border border-[var(--border)] bg-white p-3 font-mono text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={check}
            disabled={!html.trim()}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Check accessibility
          </button>
          <p className="text-xs text-[var(--text-muted)]">
            Runs entirely in your browser — nothing is uploaded. Up to {Math.round(WCAG_INPUT_LIMIT / 1000)} KB.
          </p>
        </div>
        {result?.error && <p role="alert" className="text-sm text-red-600">{result.error}</p>}
      </section>

      {result && !result.error && (
        <section className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5" aria-live="polite">
          {result.passed ? (
            <div role="status" className="space-y-1">
              <h2 className="text-lg font-semibold text-green-700">No issues found</h2>
              <p className="text-sm text-[var(--text-muted)]">
                This form passed all {result.checksRun} structural checks. Static checks cover structure only — test
                with a screen reader for full WCAG conformance.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">
                  {result.findings.length} issue{result.findings.length === 1 ? "" : "s"} found
                </h2>
                <p className="text-sm text-[var(--text-muted)]">
                  {summary?.critical} critical · {summary?.serious} serious · {summary?.moderate} moderate
                </p>
              </div>
              <ul className="space-y-4">
                {result.findings.map((finding, index) => (
                  <li key={`${finding.rule}-${index}`} className="space-y-2 rounded-lg border border-[var(--border)] bg-white p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded border px-2 py-0.5 text-xs font-medium uppercase ${SEVERITY_STYLES[finding.severity]}`}>
                        {finding.severity}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">WCAG {finding.criterion}</span>
                    </div>
                    <p className="text-sm text-[var(--text)]">{finding.message}</p>
                    <pre className="overflow-x-auto rounded bg-[var(--surface)] p-2 font-mono text-xs"><code>{finding.snippet}</code></pre>
                    <p className="text-sm"><span className="font-semibold">Fix: </span>{finding.fix}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}
