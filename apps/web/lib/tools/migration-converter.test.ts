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

  it("maps FormSubmit and Web3Forms redirect, honeypot and notification fields from real docs", () => {
    assert.equal(mappingForField("_next").target, "formlike_redirect");
    assert.equal(mappingForField("redirect").target, "formlike_redirect");
    assert.equal(mappingForField("replyto").target, "_replyto");
    assert.equal(mappingForField("botcheck").target, "_formlike_hp");
    assert.equal(mappingForField("_autoresponse").disposition, "needs setting");
    assert.equal(mappingForField("_template").disposition, "dropped");
    assert.equal(mappingForField("ccemail").disposition, "needs setting");
    assert.equal(mappingForField("recaptcha_response").disposition, "dropped");
    assert.equal(mappingForField("webhook").disposition, "needs setting");
  });

  it("emits provider honeypot fields as one hidden field", () => {
    const result = buildMigrationResult("https://api.web3forms.com/submit", [
      { tag: "input", type: "checkbox", name: "botcheck", value: "", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "_honey", value: "", required: false, placeholder: "" },
      { tag: "input", type: "text", name: "name", value: "", required: true, placeholder: "" },
    ]);
    const occurrences = result.html.match(/name="_formlike_hp"/g)?.length ?? 0;
    assert.equal(occurrences, 1);
    assert.ok(result.html.includes('<input type="hidden" name="_formlike_hp">'));
    assert.ok(!result.html.includes("checkbox"));
    assert.ok(!result.html.includes('name="botcheck"'));
    assert.ok(!result.html.includes('name="_honey"'));
  });

  it("maps the Web3Forms advanced docs form fields end to end", () => {
    const result = buildMigrationResult("https://api.web3forms.com/submit", [
      { tag: "input", type: "hidden", name: "access_key", value: "KEY", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "subject", value: "New Submission", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "from_name", value: "Site", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "ccemail", value: "partner@example.com", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "replyto", value: "", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "redirect", value: "https://example.com/thanks", required: false, placeholder: "" },
      { tag: "input", type: "checkbox", name: "botcheck", value: "", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "recaptcha_response", value: "", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "webhook", value: "https://example.com/hook", required: false, placeholder: "" },
      { tag: "input", type: "file", name: "attachment", value: "", required: false, placeholder: "" },
      { tag: "input", type: "email", name: "email", value: "", required: true, placeholder: "" },
      { tag: "textarea", type: "", name: "message", value: "", required: true, placeholder: "" },
    ]);
    assert.equal(result.backend, "Web3Forms");
    const bySource = Object.fromEntries(result.mappings.map((row) => [row.source, row.disposition]));
    assert.equal(bySource.access_key, "replaced");
    assert.equal(bySource.redirect, "mapped");
    assert.equal(bySource.botcheck, "mapped");
    assert.equal(bySource.from_name, "needs setting");
    assert.equal(bySource.ccemail, "needs setting");
    assert.equal(bySource.recaptcha_response, "dropped");
    assert.equal(bySource.webhook, "needs setting");
    assert.ok(result.html.includes('name="formlike_redirect" value="https://example.com/thanks"'));
    assert.ok(!result.html.includes('name="redirect"'));
    assert.ok(!result.html.includes('name="botcheck"'));
    assert.ok(result.html.includes('name="_replyto"'));
    assert.ok(result.html.includes('type="file" name="attachment"'));
  });

  it("maps the FormSubmit documented hidden fields end to end", () => {
    const result = buildMigrationResult("https://formsubmit.co/me@example.com", [
      { tag: "input", type: "text", name: "name", value: "", required: true, placeholder: "" },
      { tag: "input", type: "email", name: "email", value: "", required: true, placeholder: "" },
      { tag: "input", type: "hidden", name: "_next", value: "https://yourdomain.co/thanks.html", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "_subject", value: "New submission!", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "_captcha", value: "false", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "_autoresponse", value: "Thank you.", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "_template", value: "table", required: false, placeholder: "" },
      { tag: "input", type: "hidden", name: "_cc", value: "copy@example.com", required: false, placeholder: "" },
    ]);
    assert.equal(result.backend, "FormSubmit");
    const bySource = Object.fromEntries(result.mappings.map((row) => [row.source, row.disposition]));
    assert.equal(bySource._next, "mapped");
    assert.equal(bySource._autoresponse, "needs setting");
    assert.equal(bySource._template, "dropped");
    assert.equal(bySource._subject, "needs setting");
    assert.equal(bySource._captcha, "dropped");
    assert.equal(bySource._cc, "needs setting");
    assert.ok(result.html.includes('name="formlike_redirect" value="https://yourdomain.co/thanks.html"'));
    assert.ok(!result.html.includes('name="_next"'));
    assert.ok(!result.html.includes('name="_autoresponse"'));
    assert.ok(!result.html.includes('name="_template"'));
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
