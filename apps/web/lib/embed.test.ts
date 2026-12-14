import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { embedSnippet, embedSrc } from "./embed";
import { EmbedAttribution } from "@/components/embed-attribution";
import { PublicForm } from "@/app/f/[formId]/public-form";

describe("embedSnippet", () => {
  it("produces the documented one-line iframe with height control", () => {
    const snippet = embedSnippet("https://form-like.com", "fl_form1");
    const expected = [
      "<iframe",
      `  src="https://form-like.com/embed/fl_form1"`,
      `  width="100%"`,
      `  height="600"`,
      `  style="border:0;border-radius:12px;background:#ffffff"`,
      `  loading="lazy"`,
      `  title="Form — powered by form-like"`,
      "></iframe>",
    ].join("\n");
    assert.equal(snippet, expected);
    assert.equal(embedSnippet("https://form-like.com", "fl_form1", 420).includes('height="420"'), true);
  });

  it("strips trailing slashes from custom origins", () => {
    assert.equal(embedSrc("https://host.example/", "f1"), "https://host.example/embed/f1");
  });
});

describe("EmbedAttribution — free vs Pro", () => {
  const html = (pro: boolean): string => renderToStaticMarkup(createElement(EmbedAttribution, { pro }));

  it("renders a dofollow 'Powered by form-like' link on Free", () => {
    const markup = html(false);
    assert.match(markup, /embed-attribution/);
    assert.match(markup, /Powered by/);
    assert.match(markup, /href="https:\/\/form-like\.com"/);
    // Dofollow: no nofollow directive may be present.
    assert.equal(/rel="[^"]*nofollow[^"]*"/.test(markup), false);
  });

  it("renders nothing on Pro", () => {
    assert.equal(html(true), "");
  });
});

describe("embed page composition — smoke render", () => {
  it("renders a submittable form inside compact embed chrome", () => {
    const markup = renderToStaticMarkup(
      createElement(
        "main",
        null,
        createElement(PublicForm, {
          formId: "fl_form1",
          versionId: "ver_1",
          definition: {
            title: "Contact us",
            description: null,
            fields: [
              {
                fieldId: "fld_1",
                type: "short_text",
                label: "Name",
                description: null,
                required: true,
                options: null,
                ratingMax: null,
                placeholder: null,
                conditionalRule: null,
              },
            ],
          },
        }),
        createElement(EmbedAttribution, { pro: false }),
      ),
    );
    assert.match(markup, /Contact us/);
    assert.match(markup, /Name/);
    assert.match(markup, /submit-response/); // the real submit control
    assert.match(markup, /Powered by/); // attribution under the form
  });
});
