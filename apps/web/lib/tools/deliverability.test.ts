import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeDeliverability, checkDeliverability } from "./deliverability";

describe("deliverability verdicts", () => {
  it("recognizes SPF, DMARC policy, and DKIM records as good", () => {
    const result = analyzeDeliverability("example.com", {
      apex: [["v=spf1 include:mail.example.net -all"]],
      dmarc: [["v=DMARC1; p=reject; rua=mailto:postmaster@example.com"]],
      dkim: [{ selector: "google", records: [["v=DKIM1; p=abc123"]] }],
    });
    assert.equal(result.verdict, "good");
    assert.equal(result.dmarc.policy, "reject");
    assert.deepEqual(result.fixes, []);
  });

  it("reports missing and malformed records with actionable fixes", () => {
    const result = analyzeDeliverability("example.com", { apex: [["google-site-verification=abc"]], dmarc: [["v=DMARC1; rua=mailto:postmaster@example.com"]], dkim: [] });
    assert.equal(result.verdict, "poor");
    assert.equal(result.spf.status, "missing");
    assert.equal(result.dmarc.status, "invalid");
    assert.equal(result.fixes.length, 3);
  });

  it("queries the domain, DMARC label, and common DKIM selectors", async () => {
    const queries: string[] = [];
    const result = await checkDeliverability("example.com", async (name) => {
      queries.push(name);
      if (name === "example.com") return [["v=spf1 -all"]];
      if (name === "_dmarc.example.com") return [["v=DMARC1; p=none"]];
      if (name === "google._domainkey.example.com") return [["v=DKIM1; p=key"]];
      return [];
    });
    assert.equal(result.verdict, "good");
    assert.ok(queries.includes("_dmarc.example.com"));
    assert.ok(queries.includes("selector1._domainkey.example.com"));
  });
});
