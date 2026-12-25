import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildMigrationResult, detectMigrationBackend, mappingForField } from "./migration-converter";

describe("migration backend detection", () => {
  it("detects the supported service action patterns", () => {
    assert.equal(detectMigrationBackend("https://formspree.io/f/abc123"), "Formspree");
    assert.equal(detectMigrationBackend("https://formsubmit.co/me@example.com"), "FormSubmit");
    assert.equal(detectMigrationBackend("https://api.web3forms.com/submit"), "Web3Forms");
    assert.equal(detectMigrationBackend("https://example.com/submit"), "Unknown backend");
  });
});

describe("migration field mapping", () => {
  it("maps redirect, honeypot and reply-to fields and identifies settings", () => {
    assert.equal(mappingForField("_redirect").target, "formlike_redirect");
    assert.equal(mappingForField("_honey").target, "_formlike_hp");
    assert.equal(mappingForField("_replyto").target, "_replyto");
    assert.equal(mappingForField("_subject").disposition, "needs setting");
    assert.equal(mappingForField("access_key").disposition, "replaced");
  });

  it("matches the canonical endpoint snippet when given its example fields", () => {
    const result = buildMigrationResult("https://formsubmit.co/me@example.com", [
      { tag: "input", type: "text", name: "name", value: "", required: true, placeholder: "" },
      { tag: "input", type: "email", name: "email", value: "", required: true, placeholder: "" },
    ]);
    assert.equal(result.html, `<form action="https://form-like.com/api/endpoint/YOUR_FORM_ID" method="POST">
  <input type="hidden" name="formlike_key" value="YOUR_ACCESS_KEY">
  <input type="text" name="name" required>
  <input type="email" name="email" required>
  <button type="submit">Send</button>
</form>`);
  });

  it("emits the canonical endpoint shape and escapes user-controlled values", () => {
    const result = buildMigrationResult("https://formspree.io/f/abc", [
      { tag: "input", type: "text\"><script>alert(1)</script>", name: "<img src=x onerror=alert(1)>", value: "<script>alert(1)</script>", required: false, placeholder: "\" onfocus=alert(1)" },
      { tag: "input", type: "hidden", name: "_honey", value: "", required: false, placeholder: "" },
    ], "ID\"<script>", "KEY\"<img>");
    assert.ok(result.html.startsWith('<form action="https://form-like.com/api/endpoint/ID&quot;&lt;script&gt;" method="POST">'));
    assert.ok(result.html.includes('name="formlike_key" value="KEY&quot;&lt;img&gt;"'));
    assert.ok(result.html.includes('name="_formlike_hp"'));
    assert.ok(!result.html.includes("<script>"));
    assert.ok(!result.html.includes("<img"));
    assert.ok(result.html.includes("&lt;img"));
  });
});
