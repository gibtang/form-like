import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DELIVERABILITY_CHECK_DAILY_CAP, deliverabilityLimited, TOOL_TEST_DAILY_CAP, clientIpFromHeaders, testSubmitLimited } from "./rate-limit";

describe("testSubmitLimited — per-IP daily cap", () => {
  it("allows the first requests then blocks at the cap", () => {
    const now = Date.parse("2026-12-14T10:00:00Z");
    let used = 0;
    for (let i = 0; i < TOOL_TEST_DAILY_CAP; i += 1) {
      used += 1;
      assert.equal(testSubmitLimited("1.2.3.4", now + i), false, `request ${used}`);
    }
    assert.equal(testSubmitLimited("1.2.3.4", now + TOOL_TEST_DAILY_CAP), true);
  });

  it("independent IPs do not share the budget", () => {
    const now = Date.parse("2026-12-14T10:00:00Z");
    assert.equal(testSubmitLimited("9.9.9.1", now), false);
    assert.equal(testSubmitLimited("9.9.9.2", now + 1), false);
  });

  it("resets at the UTC day boundary", () => {
    const day1 = Date.parse("2026-12-14T00:00:00Z");
    for (let i = 0; i < TOOL_TEST_DAILY_CAP; i += 1) testSubmitLimited("5.6.7.8", day1 + i * 1000);
    assert.equal(testSubmitLimited("5.6.7.8", day1 + 86_399_000), true);
    // Next UTC day: budget restored.
    assert.equal(testSubmitLimited("5.6.7.8", day1 + 86_400_000), false);
  });
});

describe("deliverabilityLimited — per-IP daily cap", () => {
  it("blocks after the daily check budget and resets the next UTC day", () => {
    const now = Date.parse("2026-12-14T10:00:00Z");
    for (let i = 0; i < DELIVERABILITY_CHECK_DAILY_CAP; i += 1) {
      assert.equal(deliverabilityLimited("deliverability-test-ip", now + i), false);
    }
    assert.equal(deliverabilityLimited("deliverability-test-ip", now + DELIVERABILITY_CHECK_DAILY_CAP), true);
    assert.equal(deliverabilityLimited("deliverability-test-ip", now + 86_400_000), false);
  });
});

describe("clientIpFromHeaders", () => {
  it("takes the first x-forwarded-for hop", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.7, 70.41.3.2" });
    assert.equal(clientIpFromHeaders(headers), "203.0.113.7");
  });

  it("falls back to cf-connecting-ip then unknown", () => {
    assert.equal(clientIpFromHeaders(new Headers({ "cf-connecting-ip": "198.51.100.9" })), "198.51.100.9");
    assert.equal(clientIpFromHeaders(new Headers()), "unknown");
  });
});
