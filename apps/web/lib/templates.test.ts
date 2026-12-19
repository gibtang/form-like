import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FORM_TEMPLATES, templateById, TEMPLATE_CATEGORIES } from "./templates";
import { auditFormHtml } from "./tools/wcag-checker";

/** Extract every field control tag from template HTML. */
const controlTags = (html: string): string[] => [...html.matchAll(/<(input|select|textarea)\b[^>]*>/g)].map((tag) => tag[0]);

const fieldNames = (html: string): string[] =>
  controlTags(html)
    .map((tag) => tag.match(/name="([^"]+)"/)?.[1])
    .filter((name): name is string => Boolean(name));

describe("template library data integrity (issue #68)", () => {
  it("ships at least 12 templates with unique ids", () => {
    assert.ok(FORM_TEMPLATES.length >= 12, `expected >= 12 templates, got ${FORM_TEMPLATES.length}`);
    assert.equal(new Set(FORM_TEMPLATES.map((t) => t.id)).size, FORM_TEMPLATES.length);
  });

  it("covers all declared categories", () => {
    const used = new Set(FORM_TEMPLATES.map((t) => t.category));
    for (const category of TEMPLATE_CATEGORIES) assert.ok(used.has(category), `no template in ${category}`);
  });

  it("templateById resolves every id and rejects unknown ones", () => {
    for (const template of FORM_TEMPLATES) assert.equal(templateById(template.id), template);
    assert.equal(templateById("does-not-exist"), undefined);
  });
});

describe("template HTML validity", () => {
  it("every template is a standalone form pointed at the form-like endpoint with key + honeypot", () => {
    for (const template of FORM_TEMPLATES) {
      assert.ok(
        template.html.includes(`<form action="https://form-like.com/api/endpoint/YOUR_FORM_ID" method="POST">`),
        `${template.id}: missing endpoint form action`,
      );
      assert.ok(template.html.startsWith("<style>"), `${template.id}: expected shipped <style> block`);
      assert.ok(template.html.includes('name="formlike_key"'), `${template.id}: missing formlike_key`);
      assert.ok(template.html.includes('name="_formlike_hp"'), `${template.id}: missing honeypot`);
      assert.ok(template.html.endsWith("</form>"), `${template.id}: must end with </form>`);
      assert.ok(!template.html.includes("<script"), `${template.id}: must not embed scripts`);
    }
  });

  it("every field control has an accessible label (for/id pair, wrap, or legend)", () => {
    for (const template of FORM_TEMPLATES) {
      for (const tag of controlTags(template.html)) {
        const name = tag.match(/name="([^"]+)"/)?.[1] ?? "";
        if (name === "_formlike_hp" || tag.includes('type="hidden"') || tag.includes('type="submit"')) continue;
        if (tag.includes('type="radio"')) continue; // radio groups labeled by <legend>
        assert.ok(template.html.includes(`for="${name}"`), `${template.id}: control ${name} has no label`);
      }
      // radio groups must sit inside a fieldset with a legend (the shipped
      // <style> mentions type="radio", so anchor on the element, not CSS)
      if (template.html.includes('<input type="radio"')) {
        assert.match(template.html, /<fieldset>\s*<legend>[^<]+<\/legend>/);
      }
    }
  });

  it("required controls in HTML match the schema's required list", () => {
    for (const template of FORM_TEMPLATES) {
      const htmlRequired = controlTags(template.html)
        .filter((tag) => tag.includes("required"))
        .map((tag) => tag.match(/name="([^"]+)"/)?.[1])
        .filter((n): n is string => Boolean(n) && n !== "_formlike_hp");
      assert.deepEqual([...new Set(template.schema.required)].sort(), [...new Set(htmlRequired)].sort(), template.id);
    }
  });

  it("schema field names match the HTML field names exactly", () => {
    for (const template of FORM_TEMPLATES) {
      const htmlFields = new Set(
        fieldNames(template.html).filter((n) => n !== "_formlike_hp" && n !== "formlike_key"),
      );
      const schemaFields = new Set(Object.keys(template.schema.properties));
      assert.deepEqual([...htmlFields].sort(), [...schemaFields].sort(), template.id);
      for (const name of template.schema.required) {
        assert.ok(schemaFields.has(name), `${template.id}: required ${name} missing from properties`);
      }
    }
  });

  it("handles non-ASCII content: accents and emoji round-trip untouched", () => {
    const atelier = FORM_TEMPLATES.find((t) => t.id === "atelier-cours");
    assert.ok(atelier, "non-ASCII template fixture missing");
    for (const text of ["Nom complet", "Débutant", "Intermédiaire", "Avancé", "🏺", "l'atelier"]) {
      assert.ok(atelier.html.includes(text) || Object.values(atelier.schema.properties).some((p) => JSON.stringify(p).includes(text)), `missing ${text}`);
    }
  });
});

describe("templates pass the repo's own WCAG checker", () => {
  it("auditFormHtml reports no findings for every shipped template", () => {
    for (const template of FORM_TEMPLATES) {
      const result = auditFormHtml(template.html);
      assert.ok(result.passed, `${template.id}: ${result.findings.map((f) => f.rule).join(", ")}`);
    }
  });
});

describe("template page wiring", () => {
  it("ids are URL-safe slugs", () => {
    for (const template of FORM_TEMPLATES) assert.match(template.id, /^[a-z0-9-]+$/);
  });

  it("every template has keywords for the library filter", () => {
    for (const template of FORM_TEMPLATES) assert.ok(template.keywords.length >= 3, template.id);
  });
});
