import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  allAddressesPublic,
  assertPublicHost,
  isPublicIp,
  validateTargetUrl,
  type LookupAddress,
} from "./validate-target";

const addr = (address: string): LookupAddress[] => [{ address, family: address.includes(":") ? 6 : 4 }];

describe("validateTargetUrl — textual layer", () => {
  it("accepts public http(s) targets", () => {
    for (const raw of [
      "https://form-like.com/api/endpoint/abc",
      "http://example.com:8080/submit",
      "https://hooks.example.io/form?x=1",
    ]) {
      const check = validateTargetUrl(raw);
      assert.equal(check.ok, true, raw);
    }
  });

  it("rejects malformed input", () => {
    for (const raw of ["", "   ", "not a url", "http://", "://example.com", "example.com/submit"]) {
      const check = validateTargetUrl(raw);
      assert.equal(check.ok, false, raw);
    }
  });

  it("rejects non-http schemes", () => {
    for (const raw of ["ftp://example.com/f", "javascript:alert(1)", "file:///etc/passwd", "gopher://example.com"]) {
      const check = validateTargetUrl(raw);
      assert.equal(check.ok, false, raw);
    }
  });

  it("rejects embedded credentials", () => {
    const check = validateTargetUrl("https://user:pass@example.com/submit");
    assert.equal(check.ok, false);
  });

  it("rejects localhost and internal-sounding hostnames", () => {
    for (const raw of [
      "http://localhost:3000/api",
      "http://sub.localhost/api",
      "http://db.local/submit",
      "http://service.internal/f",
    ]) {
      const check = validateTargetUrl(raw);
      assert.equal(check.ok, false, raw);
    }
  });

  it("rejects private and loopback IP literals", () => {
    for (const raw of [
      "http://127.0.0.1:3000/submit",
      "http://10.0.0.5/f",
      "http://172.16.0.1/f",
      "http://172.31.255.255/f",
      "http://192.168.1.1/f",
      "http://169.254.169.254/latest/meta-data",
      "http://0.0.0.0/f",
      "http://100.64.0.1/f",
      "http://[::1]/submit",
      "http://[fe80::1]/submit",
      "http://[fc00::1]/submit",
      "http://[::ffff:10.0.0.1]/submit",
      "http://[::ffff:192.168.0.1]/submit",
    ]) {
      const check = validateTargetUrl(raw);
      assert.equal(check.ok, false, raw);
    }
  });

  it("accepts public IP literals at the private boundary", () => {
    for (const raw of [
      "http://172.32.0.1/f", // 172.32 is public
      "http://8.8.8.8/submit",
      "http://[::ffff:8.8.8.8]/submit", // v4-mapped public
      "http://[2606:4700::6810:84e5]/submit",
    ]) {
      const check = validateTargetUrl(raw);
      assert.equal(check.ok, true, raw);
    }
  });
});

describe("isPublicIp", () => {
  it("maps each reserved range to false", () => {
    for (const ip of [
      "0.0.0.0",
      "10.1.2.3",
      "127.0.0.1",
      "169.254.0.1",
      "169.254.169.254",
      "172.15.0.1", // public — control
      "172.16.0.1",
      "172.31.255.254",
      "192.168.0.1",
      "100.64.0.1",
      "100.127.255.254",
      "224.0.0.1",
      "255.255.255.255",
      "::",
      "::1",
      "fe80::1",
      "febf::1",
      "fc00::1",
      "fdff::1",
      "fec0::1",
      "ff02::1",
      "2001:db8::1",
      "::ffff:127.0.0.1",
    ]) {
      const expected = ip === "172.15.0.1";
      assert.equal(isPublicIp(ip), expected, ip);
    }
  });

  it("accepts public addresses", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700::6810:84e5", "[2606:4700::1]"]) {
      assert.equal(isPublicIp(ip), true, ip);
    }
  });
});

describe("assertPublicHost — DNS layer (rebind-style targets)", () => {
  it("rejects a public-looking hostname that resolves into a private range", async () => {
    const check = await assertPublicHost("rebind.example.com", async () => addr("10.9.8.7"));
    assert.equal(check.ok, false);
    if (!check.ok) assert.match(check.reason, /private or reserved/);
  });

  it("rejects when only one of several resolved addresses is private", async () => {
    const check = await assertPublicHost("mixed.example.com", async () => [
      { address: "8.8.8.8", family: 4 },
      { address: "192.168.0.10", family: 4 },
    ]);
    assert.equal(check.ok, false);
  });

  it("accepts a hostname whose addresses are all public", async () => {
    const check = await assertPublicHost("form-like.com", async () => [
      { address: "2606:4700::6810", family: 6 },
      { address: "104.26.10.10", family: 4 },
    ]);
    assert.equal(check.ok, true);
  });

  it("rejects resolution failure (NXDOMAIN style)", async () => {
    const check = await assertPublicHost("missing.example.com", async () => {
      throw new Error("NXDOMAIN");
    });
    assert.equal(check.ok, false);
    if (!check.ok) assert.match(check.reason, /Could not resolve/);
  });

  it("rejects a hostname resolving to cloud-metadata link-local", async () => {
    const check = await assertPublicHost("metadata-lookalike.example.com", async () => addr("169.254.169.254"));
    assert.equal(check.ok, false);
  });

  it("rejects an empty address set", async () => {
    assert.equal(allAddressesPublic([]), false);
  });
});
