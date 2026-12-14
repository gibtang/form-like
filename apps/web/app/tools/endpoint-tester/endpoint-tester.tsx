"use client";

import { useState } from "react";
import { buildCurlSnippet, buildFetchSnippet } from "@/lib/tools/snippets";

interface FieldRow {
  name: string;
  value: string;
}

interface TestResult {
  status: number;
  statusText: string;
  body: string;
  contentType: string;
  durationMs: number;
  finalUrl: string;
  diagnosis: { title: string; detail: string };
}

interface TestResponse {
  ok: boolean;
  result?: TestResult;
  snippets?: { curl: string; fetch: string };
  error?: string;
  message?: string;
}

const BLANK: FieldRow = { name: "name", value: "" };

/**
 * Client builder for the endpoint tester (issue #52). Snippets are generated
 * client-side from the same pure generators the proxy route uses, so the
 * snippet always matches what was (or would be) sent.
 */
export function EndpointTester() {
  const [target, setTarget] = useState("https://form-like.com/api/endpoint/YOUR_FORM_ID");
  const [key, setKey] = useState("");
  const [keyLocation, setKeyLocation] = useState<"body" | "header">("body");
  const [mode, setMode] = useState<"urlencoded" | "json">("urlencoded");
  const [fields, setFields] = useState<FieldRow[]>([{ ...BLANK }, { name: "email", value: "" }]);
  const [result, setResult] = useState<TestResult | null>(null);
  const [snippets, setSnippets] = useState<{ curl: string; fetch: string } | null>(null);
  const [snippetTab, setSnippetTab] = useState<"curl" | "fetch">("curl");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateField(index: number, patch: Partial<FieldRow>): void {
    setFields((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  async function send(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/tools/test-submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, mode, key, keyLocation, fields }),
      });
      const data = (await res.json().catch(() => null)) as TestResponse | null;
      if (!data) {
        setError("Unexpected response from the tester. Try again.");
        return;
      }
      if (!data.ok || !data.result) {
        setError(data.message ?? "The test could not run.");
        return;
      }
      setResult(data.result);
      const input = { target: data.result.finalUrl, mode, key, keyLocation, fields };
      setSnippets(data.snippets ?? { curl: buildCurlSnippet(input), fetch: buildFetchSnippet(input) });
    } catch {
      setError("Network error while contacting the tester. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const snippet = snippets ? (snippetTab === "curl" ? snippets.curl : snippets.fetch) : "";
  const diagnosisTone = result ? (result.status >= 200 && result.status < 300 ? "good" : "bad") : "bad";

  return (
    <div className="space-y-4" data-testid="endpoint-tester">
      <div className="space-y-3 rounded-xl border border-[var(--border)] bg-white p-4 sm:p-5">
        <label className="block space-y-1">
          <span className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">Endpoint URL</span>
          <input
            data-testid="target-input"
            className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="https://form-like.com/api/endpoint/YOUR_FORM_ID"
            spellCheck={false}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">Access key</span>
            <input
              data-testid="key-input"
              className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="flk_… (sent as-is; never stored)"
              spellCheck={false}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">Send key as</span>
            <select
              data-testid="key-location"
              className="w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              value={keyLocation}
              onChange={(e) => setKeyLocation(e.target.value === "header" ? "header" : "body")}
            >
              <option value="body">Body field — formlike_key (form POSTs)</option>
              <option value="header">Header — X-Formlike-Key (JSON posts)</option>
            </select>
          </label>
        </div>

        <div className="flex gap-2" role="group" aria-label="Body mode">
          {(["urlencoded", "json"] as const).map((m) => (
            <button
              key={m}
              type="button"
              data-testid={`mode-${m}`}
              onClick={() => setMode(m)}
              className={`h-9 rounded-lg border px-3 text-xs font-medium ${
                mode === m ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface)]"
              }`}
            >
              {m === "urlencoded" ? "Form (urlencoded)" : "JSON"}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">Test fields</span>
          {fields.map((field, index) => (
            <div key={index} className="flex gap-2">
              <input
                aria-label={`Field ${index + 1} name`}
                className="w-40 rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                value={field.name}
                onChange={(e) => updateField(index, { name: e.target.value })}
                spellCheck={false}
              />
              <input
                aria-label={`Field ${index + 1} value`}
                className="flex-1 rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                value={field.value}
                onChange={(e) => updateField(index, { value: e.target.value })}
                placeholder="value"
                spellCheck={false}
              />
              <button
                type="button"
                aria-label={`Remove field ${index + 1}`}
                onClick={() => setFields((rows) => rows.filter((_, i) => i !== index))}
                className="h-10 rounded-lg border border-[var(--border)] px-3 text-xs text-[var(--text-muted)] hover:bg-[var(--surface)]"
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setFields((rows) => [...rows, { name: "", value: "" }])}
            className="h-9 rounded-lg border border-[var(--border)] px-3 text-xs hover:bg-[var(--surface)]"
          >
            + Add field
          </button>
        </div>

        <button
          type="button"
          data-testid="send-test"
          onClick={send}
          disabled={busy}
          className="h-10 w-full rounded-lg bg-[var(--accent)] text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Sending…" : "Send test submission"}
        </button>
        <p className="text-xs text-[var(--text-muted)]">
          Your access key is used for this request only and is never stored or logged.
        </p>
      </div>

      {error && (
        <p role="alert" data-testid="tester-error" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {result && (
        <div className="space-y-3" data-testid="test-result">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={`rounded-lg px-2 py-1 text-sm font-semibold ${
                diagnosisTone === "good" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
              }`}
            >
              {result.status} {result.statusText}
            </span>
            <span className="text-xs text-[var(--text-muted)]">{result.durationMs} ms</span>
          </div>
          <div
            className={`rounded-lg border p-3 text-sm ${
              diagnosisTone === "good" ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"
            }`}
            data-testid="diagnosis"
          >
            <p className="font-medium">{result.diagnosis.title}</p>
            <p className="mt-1 text-[var(--text-muted)]">{result.diagnosis.detail}</p>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">Response body</p>
            <pre
              data-testid="response-body"
              className="max-h-64 overflow-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs"
            >
              {result.body || "(empty body)"}
            </pre>
          </div>
        </div>
      )}

      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-white p-4 sm:p-5" data-testid="snippet-panel">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">Reproduce this request</p>
            <div className="flex gap-1" role="tablist" aria-label="Snippet language">
              {(["curl", "fetch"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={snippetTab === tab}
                  onClick={() => setSnippetTab(tab)}
                  className={`h-8 rounded-lg px-3 text-xs font-medium ${
                    snippetTab === tab ? "bg-[var(--accent)] text-white" : "border border-[var(--border)] hover:bg-[var(--surface)]"
                  }`}
                >
                  {tab === "curl" ? "curl" : "fetch"}
                </button>
              ))}
            </div>
          </div>
          <pre data-testid="snippet-output" className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
            {snippet || liveSnippet()}
          </pre>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(snippet || liveSnippet())}
            className="h-9 rounded-lg border border-[var(--border)] px-3 text-xs hover:bg-[var(--surface)]"
          >
            Copy snippet
          </button>
      </div>
    </div>
  );

  function liveSnippet(): string {
    const input = { target, mode, key, keyLocation, fields };
    return snippetTab === "curl" ? buildCurlSnippet(input) : buildFetchSnippet(input);
  }
}
