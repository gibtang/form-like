"use client";

import { useState } from "react";
import type { DeliverabilityInput } from "@/lib/tools/deliverability";

export function DeliverabilityChecker() {
  const [domain, setDomain] = useState("");
  const [result, setResult] = useState<DeliverabilityInput | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function check(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/tools/deliverability-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ domain }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.message ?? "DNS check failed.");
      setResult(payload.result as DeliverabilityInput);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "DNS check failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={check} className="flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="deliverability-domain">Domain</label>
        <input id="deliverability-domain" type="text" autoComplete="url" placeholder="example.com" value={domain} onChange={(event) => setDomain(event.target.value)} className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3" required />
        <button disabled={loading} className="rounded-lg bg-[var(--accent)] px-5 py-3 font-semibold text-white disabled:opacity-60">{loading ? "Checking DNS…" : "Check domain"}</button>
      </form>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {result && <section aria-live="polite" className="space-y-4 rounded-xl border border-[var(--border)] p-5">
        <h2 className="text-xl font-semibold">{result.verdict === "good" ? "Good email authentication" : result.verdict === "poor" ? "Important DNS records are missing" : "Some email authentication needs attention"}</h2>
        <p className="text-sm text-[var(--text-muted)]">Results for <strong>{result.domain}</strong>. DKIM probes cover common selectors; check your mail provider for its exact selector.</p>
        <ul className="space-y-2 text-sm">
          <li><strong>SPF — {result.spf.status}</strong>{result.spf.record && <pre className="mt-1 whitespace-pre-wrap break-all">{result.spf.record}</pre>}</li>
          <li><strong>DMARC — {result.dmarc.status}{result.dmarc.policy ? ` (p=${result.dmarc.policy})` : ""}</strong>{result.dmarc.record && <pre className="mt-1 whitespace-pre-wrap break-all">{result.dmarc.record}</pre>}</li>
          <li><strong>DKIM</strong><ul className="pl-4">{result.dkim.map((item) => <li key={item.selector}>{item.selector}: {item.status}</li>)}</ul></li>
        </ul>
        {result.fixes.length > 0 && <div><h3 className="font-semibold">What to fix</h3><ul className="list-disc space-y-2 pl-5 text-sm">{result.fixes.map((fix) => <li key={fix}><code>{fix}</code></li>)}</ul></div>}
      </section>}
    </div>
  );
}
