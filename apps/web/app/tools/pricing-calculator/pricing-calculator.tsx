"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Billing, compareCosts, PROVIDER_PRICING, PRICES_VERIFIED_ON } from "@/lib/tools/pricing-comparison";

const MAX_SUBMISSIONS = 100_000;

const usd = (value: number): string =>
  value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

/**
 * Client calculator for /tools/pricing-calculator (issue #84). All math comes
 * from the pure compareCosts() over the verified dataset — no prices live in
 * this component.
 */
export function PricingCalculator() {
  const [submissions, setSubmissions] = useState(500);
  const [billing, setBilling] = useState<Billing>("monthly");

  const rows = useMemo(() => compareCosts(submissions, billing), [submissions, billing]);

  return (
    <div className="space-y-8" data-testid="pricing-calculator">
      <section className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <label htmlFor="submissions" className="block text-sm font-semibold">
            Submissions per month:{" "}
            <span data-testid="submissions-value" className="text-[var(--accent)]">
              {submissions.toLocaleString("en-US")}
            </span>
          </label>
          <div className="flex items-center gap-2" role="group" aria-label="Billing period">
            <button
              type="button"
              data-testid="billing-monthly"
              aria-pressed={billing === "monthly"}
              onClick={() => setBilling("monthly")}
              className={`h-9 rounded-lg border px-3 text-sm ${billing === "monthly" ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border)] hover:bg-white"}`}
            >
              Monthly billing
            </button>
            <button
              type="button"
              data-testid="billing-annual"
              aria-pressed={billing === "annual"}
              onClick={() => setBilling("annual")}
              className={`h-9 rounded-lg border px-3 text-sm ${billing === "annual" ? "border-[var(--accent)] bg-[var(--accent)] text-white" : "border-[var(--border)] hover:bg-white"}`}
            >
              Annual billing
            </button>
          </div>
        </div>
        <input
          id="submissions"
          data-testid="pricing-slider"
          type="range"
          min={10}
          max={MAX_SUBMISSIONS}
          step={10}
          value={submissions}
          onChange={(event) => setSubmissions(Number(event.target.value))}
          className="w-full accent-[var(--accent)]"
          aria-valuetext={`${submissions} submissions per month`}
        />
        <div className="flex justify-between text-xs text-[var(--text-muted)]">
          <span>10</span>
          <span>50k</span>
          <span>100k</span>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          What you&apos;d pay at {submissions.toLocaleString("en-US")} submissions/month
        </h2>
        <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
          <table className="w-full text-sm" data-testid="cost-rows">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <th className="px-3 py-2">Provider</th>
                <th className="px-3 py-2">Plan needed</th>
                <th className="px-3 py-2">Cost / month</th>
                <th className="px-3 py-2">Cost / year</th>
                <th className="px-3 py-2">What that plan includes</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const own = row.providerId === "formlike";
                return (
                  <tr
                    key={row.providerId}
                    data-testid={`cost-row-${row.providerId}`}
                    className={`border-b border-[var(--border)] last:border-0 ${own ? "bg-[var(--surface)]" : ""}`}
                  >
                    <td className="px-3 py-2 font-medium">
                      {row.providerName}
                      {own && (
                        <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 align-middle text-xs font-medium text-white">
                          this tool
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">{row.planName ?? "—"}</td>
                    <td className="px-3 py-2 font-semibold">{row.perMonth === null ? "—" : usd(row.perMonth)}</td>
                    <td className="px-3 py-2">{row.perYear === null ? "—" : usd(row.perYear)}</td>
                    <td className="px-3 py-2 text-xs text-[var(--text-muted)]">{row.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Annual billing shows each provider&apos;s billed-annually per-month rate where one exists (12× that rate is the
          year total). Providers without an annual plan keep their monthly price. Volumes above every listed plan show
          &ldquo;—&rdquo; instead of a made-up enterprise number.
        </p>
      </section>

      <section className="space-y-2 text-sm">
        <h2 className="font-semibold">How the math works</h2>
        <p>
          For your volume we pick each provider&apos;s cheapest plan whose submission cap still covers you — the plan you
          would actually have to buy — and show its price under your billing choice. Form-like&apos;s free tier is a
          250/month hard stop: at 251 the calculator moves you to Pro at $9.99/month, because that is exactly what
          happens (the form stops accepting responses until you upgrade).
        </p>
      </section>

      <section className="space-y-2 text-sm">
        <h2 className="font-semibold">Price verification</h2>
        <ul className="space-y-1" data-testid="verification-stamps">
          {PROVIDER_PRICING.map((provider) => (
            <li key={provider.id} className="text-[var(--text-muted)]">
              <span className="rounded border border-[var(--border)] px-1.5 py-0.5 text-xs">
                Prices verified {PRICES_VERIFIED_ON}
              </span>{" "}
              {provider.name} —{" "}
              <a href={provider.sourceUrl} className="text-[var(--accent)] hover:underline" rel="noopener noreferrer">
                {provider.sourceUrl.replace(/^https?:\/\//, "")}
              </a>
            </li>
          ))}
        </ul>
        <p className="text-xs text-[var(--text-muted)]">
          Competitor prices drift; this dataset lives in the repo with the verification date and is re-checked
          quarterly. Form-like&apos;s own plans are on the{" "}
          <Link href="/pricing" className="text-[var(--accent)] hover:underline">pricing page</Link>.
        </p>
      </section>
    </div>
  );
}
