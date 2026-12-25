/**
 * Price dataset + cost math for /tools/pricing-calculator (issue #84).
 *
 * Every competitor price below was read from the provider's own pricing page
 * on the date in `verifiedOn` and must be re-verified before that date is
 * bumped (Typeform/Jotform: served HTML; Tally: rendered page, its Pro price
 * is client-side). Never display a price that has not been verified this way;
 * omit the provider instead. Own form-like plans come from /pricing.
 */

export const PRICES_VERIFIED_ON = "2026-12-25";

export type Billing = "monthly" | "annual";

export interface ProviderPlan {
  name: string;
  /** USD per month when billed monthly. */
  monthlyPrice: number;
  /** USD per-month equivalent when billed annually; null when the plan has no annual option. */
  annualPerMonth: number | null;
  /** Included submissions per month; null = unlimited. */
  cap: number | null;
}

export interface ProviderPricing {
  id: string;
  name: string;
  /** The page each price was read from. */
  sourceUrl: string;
  plans: ProviderPlan[];
  /** Volume-irrelevant context shown alongside the row (e.g. Tally Pro). */
  extra?: string;
}

export const PROVIDER_PRICING: ProviderPricing[] = [
  {
    id: "typeform",
    name: "Typeform",
    sourceUrl: "https://typeform.com/pricing/",
    plans: [
      { name: "Basic", monthlyPrice: 39, annualPerMonth: 28, cap: 100 },
      { name: "Plus", monthlyPrice: 79, annualPerMonth: 56, cap: 1000 },
      { name: "Business", monthlyPrice: 129, annualPerMonth: 91, cap: 10_000 },
    ],
    extra: "Plans listed start at Basic; Typeform's free tier is not included in this math.",
  },
  {
    id: "jotform",
    name: "Jotform",
    sourceUrl: "https://www.jotform.com/pricing/",
    plans: [
      { name: "Starter (free)", monthlyPrice: 0, annualPerMonth: 0, cap: 100 },
      { name: "Bronze", monthlyPrice: 39, annualPerMonth: 34, cap: 1000 },
      { name: "Silver", monthlyPrice: 49, annualPerMonth: 39, cap: 2500 },
      { name: "Gold", monthlyPrice: 129, annualPerMonth: 99, cap: 10_000 },
    ],
  },
  {
    id: "tally",
    name: "Tally",
    sourceUrl: "https://tally.so/pricing",
    plans: [{ name: "Free", monthlyPrice: 0, annualPerMonth: 0, cap: null }],
    extra:
      "Tally's free plan covers unlimited forms and submissions (fair use). Pro is $29/month ($24/month billed yearly) for branding and advanced features — not needed for volume.",
  },
  {
    id: "formlike",
    name: "Form-like",
    sourceUrl: "https://form-like.com/pricing",
    plans: [
      { name: "Free", monthlyPrice: 0, annualPerMonth: 0, cap: 250 },
      { name: "Pro", monthlyPrice: 9.99, annualPerMonth: null, cap: null },
    ],
    extra: "Free has a 250 submissions/month hard stop: the form stops accepting responses until you upgrade. Pro removes the cap.",
  },
];

export interface CostRow {
  providerId: string;
  providerName: string;
  /** Cheapest plan covering the volume; null when no listed plan does. */
  planName: string | null;
  /** Effective USD per month under the selected billing; null when uncovered. */
  perMonth: number | null;
  /** Effective USD per year (12 × perMonth); null when uncovered. */
  perYear: number | null;
  covered: boolean;
  note: string;
}

/**
 * Cheapest plan of a provider that includes `submissions` per month. Pure;
 * the UI and tests share it.
 */
export function planForVolume(provider: ProviderPricing, submissions: number): ProviderPlan | null {
  let best: ProviderPlan | null = null;
  for (const plan of provider.plans) {
    const covers = plan.cap === null || submissions <= plan.cap;
    if (!covers) continue;
    if (best === null || priceBasis(plan, "monthly") < priceBasis(best, "monthly")) best = plan;
  }
  return best;
}

function priceBasis(plan: ProviderPlan, billing: Billing): number {
  if (billing === "annual" && plan.annualPerMonth !== null) return plan.annualPerMonth;
  return plan.monthlyPrice;
}

/**
 * One row per provider: the plan you would need and what it actually costs
 * at `submissions` per month under `billing`. Annual pricing uses the
 * provider's billed-annually per-month equivalent when it has one; providers
 * without an annual plan keep their monthly price and say so.
 */
export function compareCosts(submissions: number, billing: Billing): CostRow[] {
  return PROVIDER_PRICING.map((provider) => {
    const plan = planForVolume(provider, submissions);
    if (!plan) {
      return {
        providerId: provider.id,
        providerName: provider.name,
        planName: null,
        perMonth: null,
        perYear: null,
        covered: false,
        note: `No listed plan includes ${submissions.toLocaleString("en-US")} submissions/month — sales/enterprise territory.`,
      };
    }
    const annual = plan.annualPerMonth !== null;
    const perMonth = priceBasis(plan, billing);
    const covered = true;
    const capText = plan.cap === null
      ? "unlimited submissions"
      : `${plan.cap.toLocaleString("en-US")} submissions/month included`;
    const annualText = annual
      ? "annual billing uses the provider's billed-annually rate"
      : "no annual plan — billed monthly";
    return {
      providerId: provider.id,
      providerName: provider.name,
      planName: plan.name,
      perMonth,
      perYear: Math.round(perMonth * 12 * 100) / 100,
      covered,
      note: `${capText}. ${annualText}${provider.extra ? ` ${provider.extra}` : ""}`,
    };
  });
}
