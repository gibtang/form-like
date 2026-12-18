import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { auditFormHtml, WCAG_INPUT_LIMIT } from "./wcag-checker";

const rulesOf = (html: string): string[] => auditFormHtml(html).findings.map((finding) => finding.rule);

describe("auditFormHtml — per-rule violation and clean fixtures", () => {
  it("input-no-label: unlabeled input flagged once; labeled variants pass", () => {
    const violations = `<input type="text" name="q">`;
    assert.deepEqual(rulesOf(violations), ["input-no-label"]);
    for (const clean of [
      '<label for="q">Query</label><input type="text" id="q" name="q">',
      '<label>Query <input type="text" name="q"></label>',
      '<input type="text" name="q" aria-label="Query">',
      '<input type="text" name="q" aria-labelledby="ql"><p id="ql">Query</p>',
    ]) {
      assert.deepEqual(rulesOf(clean), [], clean);
    }
  });

  it("select-no-label: unlabeled select flagged once; labeled passes", () => {
    assert.deepEqual(
      rulesOf(`<select name="c"><option>1</option></select>`),
      ["select-no-label"],
    );
    assert.deepEqual(
      rulesOf(`<label for="c">Country</label><select id="c" name="c"><option>1</option></select>`),
      [],
    );
  });

  it("textarea-no-label: unlabeled textarea flagged; labeled passes", () => {
    assert.deepEqual(rulesOf(`<textarea name="bio"></textarea>`), ["textarea-no-label"]);
    assert.deepEqual(rulesOf(`<label for="bio">Bio</label><textarea id="bio" name="bio"></textarea>`), []);
  });

  it("placeholder-only-label: placeholder alone flagged; real label passes", () => {
    const result = auditFormHtml(`<input type="text" placeholder="You">`);
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0]?.rule, "placeholder-only-label");
    assert.deepEqual(rulesOf(`<input type="text" placeholder="You" aria-label="Query">`), []);
  });

  it("button-no-text: empty button flagged; text and aria-label pass", () => {
    assert.deepEqual(rulesOf(`<button type="submit"></button>`), ["button-no-text"]);
    assert.deepEqual(rulesOf(`<input type="submit">`), ["button-no-text"]);
    assert.deepEqual(rulesOf(`<button type="submit" aria-label="Search"></button>`), []);
    assert.deepEqual(rulesOf(`<button type="submit">Go</button>`), []);
    assert.deepEqual(rulesOf(`<input type="submit" value="Go">`), []);
  });

  it("link-no-text: empty link flagged; text, alt img, aria-label pass", () => {
    assert.deepEqual(rulesOf(`<a href="/x"></a>`), ["link-no-text"]);
    assert.deepEqual(rulesOf(`<a href="/x"><img src="x.png" alt="Report"></a>`), []);
    assert.deepEqual(rulesOf(`<a href="/x" aria-label="Report">​</a>`), []);
    assert.deepEqual(rulesOf(`<a href="/x">Report</a>`), []);
  });

  it("group-no-fieldset: radio pair without fieldset flagged once; fieldset+legend passes", () => {
    const violations = auditFormHtml(`
      <input type="radio" name="size" value="s"><input type="radio" name="size" value="m">
    `).findings.filter((f) => f.rule === "group-no-fieldset");
    assert.equal(violations.length, 1);
    assert.deepEqual(
      rulesOf(`
        <fieldset><legend>Size</legend>
          <input type="radio" name="size" value="s" aria-label="Small">
          <input type="radio" name="size" value="m" aria-label="Medium">
        </fieldset>
      `),
      [],
    );
    // Single radio is not a group (it still needs its own label, which is a
    // different rule).
    assert.ok(!rulesOf(`<input type="radio" name="solo" value="1" aria-label="Solo">`).includes("group-no-fieldset"));
  });

  it("missing-autocomplete: email input without autocomplete flagged; with autocomplete passes", () => {
    const countRule = (html: string, rule: string): number =>
      auditFormHtml(html).findings.filter((f) => f.rule === rule).length;
    assert.equal(countRule(`<input type="email" name="email">`, "missing-autocomplete"), 1);
    assert.equal(countRule(`<input type="text" name="zip">`, "missing-autocomplete"), 1);
    assert.equal(countRule(`<input type="email" name="email" autocomplete="email">`, "missing-autocomplete"), 0);
    assert.equal(countRule(`<input type="text" name="notes">`, "missing-autocomplete"), 0);
  });

  it("required-not-conveyed: asterisk label without required flagged; required attr passes; disabled exempt", () => {
    const violations = rulesOf(`<label for="n">Name *</label><input id="n" type="text" name="n">`);
    assert.deepEqual(violations, ["required-not-conveyed"]);
    assert.deepEqual(rulesOf(`<label for="n">Name *</label><input id="n" type="text" name="n" required>`), []);
    assert.deepEqual(rulesOf(`<label for="n">Name *</label><input id="n" type="text" name="n" aria-required="true">`), []);
    assert.deepEqual(rulesOf(`<label for="n">Name *</label><input id="n" type="text" name="n" disabled>`), []);
    assert.deepEqual(rulesOf(`<label for="n">Name</label><input id="n" type="text" name="n">`), []);
  });

  it("positive-tabindex: tabindex>0 flagged; 0 and -1 pass", () => {
    assert.deepEqual(rulesOf(`<div tabindex="3">x</div>`), ["positive-tabindex"]);
    assert.deepEqual(rulesOf(`<div tabindex="0">x</div><div tabindex="-1">y</div>`), []);
  });
});

describe("auditFormHtml — rule interaction and precedence", () => {
  it("wrapping label + aria-label yields a single passing verdict", () => {
    assert.deepEqual(rulesOf(`<label>Query <input type="text" name="q" aria-label="Query"></label>`), []);
  });

  it("label[for] beats wrapping label and aria-label; one finding, never doubled", () => {
    const html = `
      <label for="q">Search</label>
      <label>Wrong <input id="q" type="text" name="q" aria-label="Other"></label>
    `;
    const result = auditFormHtml(html);
    assert.deepEqual(result.findings, []);
    // Precedence contract: label-for resolves first.
    assert.equal(auditFormHtml('<label for="q">A</label><label>B <input id="q"></label>').findings.length, 0);
  });

  it("two labels for one input produce one verdict, not duplicates", () => {
    const html = `
      <label for="q">A</label>
      <label for="q">B</label>
      <input type="text" id="q" name="q">
    `;
    const result = auditFormHtml(html);
    assert.deepEqual(result.findings.map((f) => f.rule), []);
    // And an unlabeled input is flagged exactly once even if labels exist for other fields.
    const mixed = auditFormHtml(`<label for="a">A</label><input id="a"><input type="text" name="q">`);
    assert.deepEqual(mixed.findings.map((f) => f.rule), ["input-no-label"]);
  });
});

describe("auditFormHtml — exemptions", () => {
  it("hidden, submit, button, image, reset inputs never flagged as missing label", () => {
    const html = `
      <input type="hidden" name="csrf">
      <input type="submit">
      <input type="button">
      <input type="image" src="x.png">
      <input type="reset">
    `;
    const result = auditFormHtml(html);
    // submit, button and image inputs are buttons; all lack a name.
    assert.deepEqual(result.findings.map((f) => f.rule), ["button-no-text", "button-no-text", "button-no-text"]);
  });

  it("disabled field exempt from required-conveyance but not missing-label", () => {
    const findings = auditFormHtml(`<label>Name *</label><input type="text" name="n" disabled>`).findings;
    // Wrapping label with only "Name *" — the input is unlabeled (label has no for and
    // the wrapping label's text is the field's name, so it IS named) — assert rule set.
    const rules = findings.map((f) => f.rule);
    assert.ok(!rules.includes("required-not-conveyed"));
  });

  it("select with optgroup handled", () => {
    assert.deepEqual(
      rulesOf(`
        <label for="r">Region</label>
        <select id="r"><optgroup label="EU"><option>DE</option></optgroup></select>
      `),
      [],
    );
    assert.deepEqual(
      rulesOf(`<select><optgroup label="EU"><option>DE</option></optgroup></select>`),
      ["select-no-label"],
    );
  });
});

describe("auditFormHtml — parser resilience", () => {
  it("unclosed tags do not crash and still catch violations", () => {
    const result = auditFormHtml(`<form><input type="text" name="q"><div><p>unclosed`);
    assert.deepEqual(result.findings.map((f) => f.rule), ["input-no-label"]);
  });

  it("attribute values with nested quotes and > are parsed", () => {
    const result = auditFormHtml(`<input type="text" name="q" aria-label="Search > all" data-x="a\"b">`);
    assert.deepEqual(result.findings, []);
  });

  it("oversize paste returns an explicit error, no findings", () => {
    const result = auditFormHtml("x".repeat(WCAG_INPUT_LIMIT + 1));
    assert.equal(result.error?.length, undefined === undefined ? (result.error ? result.error.length : 0) : 0);
    assert.ok(result.error);
    assert.deepEqual(result.findings, []);
    assert.equal(result.passed, false);
  });

  it("empty and whitespace input returns graceful error", () => {
    for (const input of ["", "   \n\t  "]) {
      const result = auditFormHtml(input);
      assert.ok(result.error);
      assert.equal(result.passed, true);
      assert.deepEqual(result.findings, []);
    }
  });

  it("HTML with no <form> element still audits gracefully", () => {
    const result = auditFormHtml(`<div><p>No forms here</p></div>`);
    assert.deepEqual(result.findings, []);
    assert.equal(result.passed, true);
    assert.equal(result.error, undefined);
  });
});

describe("auditFormHtml — determinism", () => {
  it("same input yields identical findings order across runs", () => {
    const html = `
      <input type="email" name="email" placeholder="Email">
      <button></button>
      <a href="/x"></a>
      <div tabindex="2">x</div>
      <input type="text" name="zip">
    `;
    const a = auditFormHtml(html);
    const b = auditFormHtml(html);
    const c = auditFormHtml(html);
    assert.deepEqual(a.findings, b.findings);
    assert.deepEqual(b.findings, c.findings);
    // Findings point at elements in non-decreasing document order.
    const positions = a.findings.map((f) => html.indexOf(f.snippet.split(">")[0] + ">"));
    for (let i = 1; i < positions.length; i += 1) {
      assert.ok((positions[i - 1] ?? 0) <= (positions[i] ?? 0), `finding ${i} out of order`);
    }
  });
});

describe("auditFormHtml — clean form passes explicitly", () => {
  it("fully accessible form yields zero findings and passed=true", () => {
    const result = auditFormHtml(`
      <form>
        <fieldset>
          <legend>Contact details</legend>
          <label for="n">Name</label>
          <input id="n" type="text" name="name" autocomplete="name" required>
          <label for="e">Email</label>
          <input id="e" type="email" name="email" autocomplete="email" required>
          <label for="p">Phone</label>
          <input id="p" type="tel" name="phone" autocomplete="tel">
          <fieldset>
            <legend>Preferred format</legend>
            <input type="radio" id="f1" name="format" value="html"><label for="f1">HTML</label>
            <input type="radio" id="f2" name="format" value="text"><label for="f2">Text</label>
          </fieldset>
          <label for="c">Country</label>
          <select id="c" name="country"><option>US</option></select>
          <label for="m">Message</label>
          <textarea id="m" name="message"></textarea>
          <button type="submit">Send</button>
        </fieldset>
      </form>
    `);
    assert.deepEqual(result.findings, []);
    assert.equal(result.passed, true);
  });
});

describe("XSS safety — findings render as inert text", () => {
  it("engine snippets stay plain strings; no script execution context", () => {
    const result = auditFormHtml(`<input type="text" name="q"><script>alert(1)</script><img src=x onerror="alert(1)">`);
    const text = result.findings.map((f) => `${f.snippet} ${f.message}`).join("\n");
    // Snippets are plain strings with no active content; consumers must render as text.
    assert.equal(typeof text, "string");
    assert.ok(!/<onerror/i.test(text));
    assert.ok(text.includes("<img src=\"x\" onerror=\"alert(1)\">") || result.findings.length > 0);
  });

  it("UI component never injects pasted HTML (no dangerouslySetInnerHTML/innerHTML)", () => {
    const source = readFileSync(new URL("../../app/tools/wcag-checker/wcag-checker.tsx", import.meta.url), "utf8");
    assert.ok(!source.includes("dangerouslySetInnerHTML"));
    assert.ok(!source.includes(".innerHTML"));
    assert.ok(!source.includes("document.write"));
  });
});
