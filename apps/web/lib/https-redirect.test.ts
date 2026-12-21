import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { httpsOriginFor } from "./https-redirect";

function headersWith(values: Record<string, string>) {
  return (name: string) => values[name] ?? null;
}

describe("httpsOriginFor", () => {
  it("redirects http requests to the production hosts", () => {
    assert.equal(
      httpsOriginFor(headersWith({ host: "form-like.com" }), "http:"),
      "https://form-like.com",
    );
    assert.equal(
      httpsOriginFor(headersWith({ host: "www.form-like.com" }), "http:"),
      "https://www.form-like.com",
    );
  });

  it("prefers x-forwarded-proto (proxy-terminated TLS)", () => {
    assert.equal(
      httpsOriginFor(headersWith({ host: "form-like.com", "x-forwarded-proto": "http" }), "https:"),
      "https://form-like.com",
    );
    assert.equal(
      httpsOriginFor(headersWith({ host: "form-like.com", "x-forwarded-proto": "https,http" }), "http:"),
      null,
    );
  });

  it("leaves https requests alone (no redirect loop)", () => {
    assert.equal(httpsOriginFor(headersWith({ host: "form-like.com" }), "https:"), null);
  });

  it("leaves localhost, previews, and other hosts alone", () => {
    assert.equal(httpsOriginFor(headersWith({ host: "localhost:3000" }), "http:"), null);
    assert.equal(httpsOriginFor(headersWith({ host: "127.0.0.1:3000" }), "http:"), null);
    assert.equal(httpsOriginFor(headersWith({ host: "form-like.example.workers.dev" }), "http:"), null);
    assert.equal(httpsOriginFor(headersWith({ host: "evil-form-like.com" }), "http:"), null);
    assert.equal(httpsOriginFor(headersWith({}), "http:"), null);
  });
});
