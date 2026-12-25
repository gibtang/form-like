import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compareCosts,
  planForVolume,
  PROVIDER_PRICING,
  PRICES_VERIFIED_ON,
  type ProviderPricing,
} from "./pricing-comparison";

function provider(id: string): ProviderPricing {
  const found = PROVIDER_PRICING.find((p) => p.id === id);
  assert.ok(found, `provider ${id} present`);
  return found;
}

describe("compareCosts — form-like free-cap boundary (250/251)", () => {
  it("keeps the free plan at exactly 250 submissions", () => {
    const rows = compareCosts(250, "monthly");
    const formlike = rows.find((r) => r.providerId === "formlike");
    assert.ok(formlike);
    assert.equal(formlike.planName, "Free");
    assert.equal(formlike.perMonth, 0);
    assert.equal(formlike.perYear, 0);
    assert.equal(formlike.covered, true);
  });

  it("needs Pro at 251 submissions", () => {
    const rows = compareCosts(251, "monthly");
    const formlike = rows.find((r) => r.providerId === "formlike");
    assert.ok(formlike);
    assert.equal(formlike.planName, "Pro");
    assert.equal(formlike.perMonth, 9.99);
    assert.equal(formlike.perYear, 119.88);
  });

  it("keeps monthly price under annual billing (no annual plan) and says so", () => {
    const rows = compareCosts(251, "annual");
    const formlike = rows.find((r) => r.providerId === "formlike");
    assert.ok(formlike);
    assert.equal(formlike.perMonth, 9.99);
    assert.equal(formlike.perYear, 119.88);
    assert.match(formlike.note, /no annual plan/);
  });

  it("never charges Pro within the cap under annual billing", () => {
    const rows = compareCosts(250, "annual");
    const formlike = rows.find((r) => r.providerId === "formlike");
    assert.ok(formlike);
    assert.equal(formlike.planName, "Free");
    assert.equal(formlike.perMonth, 0);
  });
});

describe("compareCosts — competitor cap boundaries", () => {
  it("moves Typeform from Basic to Plus at 101 responses and prices annual at the billed-annually rate", () => {
    const monthly = compareCosts(100, "monthly");
    const t100 = monthly.find((r) => r.providerId === "typeform");
    assert.ok(t100);
    assert.equal(t100.planName, "Basic");
    assert.equal(t100.perMonth, 39);
    assert.equal(t100.perYear, 468);

    const over = compareCosts(101, "monthly");
    const t101 = over.find((r) => r.providerId === "typeform");
    assert.ok(t101);
    assert.equal(t101.planName, "Plus");
    assert.equal(t101.perMonth, 79);

    const annual = compareCosts(100, "annual");
    const ta = annual.find((r) => r.providerId === "typeform");
    assert.ok(ta);
    assert.equal(ta.planName, "Basic");
    assert.equal(ta.perMonth, 28);
    assert.equal(ta.perYear, 336);
  });

  it("keeps Jotform free at 100, Bronze at 101, Silver above Bronze's cap, Gold above Silver's", () => {
    assert.equal(compareCosts(100, "monthly").find((r) => r.providerId === "jotform")?.planName, "Starter (free)");
    assert.equal(compareCosts(100, "monthly").find((r) => r.providerId === "jotform")?.perMonth, 0);
    assert.equal(compareCosts(101, "monthly").find((r) => r.providerId === "jotform")?.planName, "Bronze");
    assert.equal(compareCosts(1000, "monthly").find((r) => r.providerId === "jotform")?.planName, "Bronze");
    assert.equal(compareCosts(1001, "monthly").find((r) => r.providerId === "jotform")?.perMonth, 49);
    assert.equal(compareCosts(2500, "monthly").find((r) => r.providerId === "jotform")?.planName, "Silver");
    assert.equal(compareCosts(2501, "monthly").find((r) => r.providerId === "jotform")?.perMonth, 129);
    assert.equal(compareCosts(2501, "annual").find((r) => r.providerId === "jotform")?.perMonth, 99);
  });

  it("reports uncovered volume instead of inventing an enterprise price", () => {
    const rows = compareCosts(10_001, "monthly");
    const typeform = rows.find((r) => r.providerId === "typeform");
    const jotform = rows.find((r) => r.providerId === "jotform");
    assert.ok(typeform && jotform);
    assert.equal(typeform.planName, null);
    assert.equal(typeform.perMonth, null);
    assert.equal(typeform.covered, false);
    assert.equal(jotform.planName, null);
    assert.match(typeform.note, /No listed plan includes/);
  });

  it("keeps Tally free at any volume and mentions Pro as feature-only", () => {
    const rows = compareCosts(100_000, "monthly");
    const tally = rows.find((r) => r.providerId === "tally");
    assert.ok(tally);
    assert.equal(tally.planName, "Free");
    assert.equal(tally.perMonth, 0);
    assert.equal(tally.covered, true);
    assert.match(tally.note, /fair use/);
  });
});

describe("planForVolume", () => {
  it("always picks the cheapest covering plan when prices are not monotonic with caps", () => {
    const synthetic: ProviderPricing = {
      id: "x",
      name: "X",
      sourceUrl: "https://example.com/pricing",
      plans: [
        { name: "Big cheap", monthlyPrice: 10, annualPerMonth: null, cap: 5000 },
        { name: "Small dear", monthlyPrice: 20, annualPerMonth: null, cap: 100 },
      ],
    };
    assert.equal(planForVolume(synthetic, 50)?.name, "Big cheap");
    assert.equal(planForVolume(synthetic, 5000)?.name, "Big cheap");
    assert.equal(planForVolume(synthetic, 5001), null);
  });
});

describe("dataset hygiene", () => {
  it("every provider carries a verified date and a source URL, and form-like matches own pricing", () => {
    for (const provider of PROVIDER_PRICING) {
      assert.match(provider.sourceUrl, /^https?:\/\//);
      assert.equal(PRICES_VERIFIED_ON, "2026-12-25");
      assert.ok(provider.plans.length > 0);
    }
    const formlike = provider("formlike");
    const [free, pro] = formlike.plans;
    assert.ok(free && pro);
    assert.deepEqual([free.name, pro.name], ["Free", "Pro"]);
    assert.equal(free.cap, 250);
    assert.equal(pro.monthlyPrice, 9.99);
    assert.equal(pro.cap, null);
  });

  it("prices are non-negative and monthly/annual rates stay paired", () => {
    for (const p of PROVIDER_PRICING) {
      for (const plan of p.plans) {
        assert.ok(plan.monthlyPrice >= 0);
        assert.ok(plan.annualPerMonth === null || plan.annualPerMonth <= plan.monthlyPrice);
        assert.ok(plan.cap === null || plan.cap > 0);
      }
    }
  });

  it("covers all four providers in row order", () => {
    assert.deepEqual(
      compareCosts(500, "monthly").map((r) => r.providerId),
      ["typeform", "jotform", "tally", "formlike"],
    );
  });
});
