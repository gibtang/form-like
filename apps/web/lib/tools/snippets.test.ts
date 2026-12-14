import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCurlSnippet,
  buildFetchSnippet,
  buildJsonBody,
  payloadFields,
  shellQuote,
} from "./snippets";

const base = {
  target: "https://form-like.com/api/endpoint/fl_form1",
  key: "flk_abc123",
  fields: [
    { name: "name", value: "Ada Lovelace" },
    { name: "email", value: "ada@example.com" },
  ],
};

describe("curl snippets", () => {
  it("urlencoded mode puts the key in the body as formlike_key", () => {
    const snippet = buildCurlSnippet({ ...base, mode: "urlencoded", keyLocation: "body" });
    const expected = [
      "curl -X POST 'https://form-like.com/api/endpoint/fl_form1' \\",
      "  -H 'Content-Type: application/x-www-form-urlencoded' \\",
      "  --data-urlencode 'formlike_key=flk_abc123' \\",
      "  --data-urlencode 'name=Ada Lovelace' \\",
      "  --data-urlencode 'email=ada@example.com'",
    ].join("\n");
    assert.equal(snippet, expected);
  });

  it("json mode sends X-Formlike-Key header and a JSON body", () => {
    const snippet = buildCurlSnippet({ ...base, mode: "json", keyLocation: "header" });
    const expected = [
      "curl -X POST 'https://form-like.com/api/endpoint/fl_form1' \\",
      "  -H 'X-Formlike-Key: flk_abc123' \\",
      "  -H 'Content-Type: application/json' \\",
      '  -d \'{"name":"Ada Lovelace","email":"ada@example.com"}\'',
    ].join("\n");
    assert.equal(snippet, expected);
  });

  it("json mode can carry the key in the body instead", () => {
    const snippet = buildCurlSnippet({ ...base, mode: "json", keyLocation: "body" });
    assert.ok(snippet.includes(`-d '{"formlike_key":"flk_abc123",`));
    assert.ok(!snippet.includes("X-Formlike-Key"));
  });

  it("escapes single quotes in values for POSIX shells", () => {
    assert.equal(shellQuote("O'Brien"), `'O'\\''Brien'`);
    const snippet = buildCurlSnippet({
      ...base,
      mode: "urlencoded",
      keyLocation: "body",
      fields: [{ name: "msg", value: "it's alive" }],
    });
    assert.ok(snippet.includes(`--data-urlencode 'msg=it'\\''s alive'`));
  });

  it("keeps non-ASCII values byte-correct: JSON stays literal UTF-8", () => {
    const body = buildJsonBody({
      ...base,
      mode: "json",
      keyLocation: "header",
      fields: [{ name: "greeting", value: "こんにちは héllo 👋" }],
    });
    assert.equal(body, `{"greeting":"こんにちは héllo 👋"}`);
  });

  it("escapes double quotes, backslashes, and newlines in JSON values", () => {
    const body = buildJsonBody({
      ...base,
      mode: "json",
      keyLocation: "header",
      fields: [{ name: "msg", value: 'say "hi"\\done\nnext\tline' }],
    });
    assert.equal(body, '{"msg":"say \\"hi\\"\\\\done\\nnext\\tline"}');
    assert.deepEqual(JSON.parse(body).msg, 'say "hi"\\done\nnext\tline');
  });

  it("urlencodes non-ASCII and specials via --data-urlencode (value passed raw)", () => {
    const snippet = buildCurlSnippet({
      ...base,
      mode: "urlencoded",
      keyLocation: "body",
      fields: [{ name: "greeting", value: "中文 value&x=1" }],
    });
    // curl percent-encodes; the snippet must carry the raw characters so the
    // paste reproduces the same bytes.
    assert.ok(snippet.includes(`--data-urlencode 'greeting=中文 value&x=1'`));
  });

  it("round-trips a JSON-mode snippet body through JSON.parse", () => {
    const snippet = buildCurlSnippet({
      ...base,
      mode: "json",
      keyLocation: "header",
      fields: [{ name: "s", value: "quotes ' and \" plus 中文" }],
    });
    const dashD = snippet.split("\n").find((l) => l.includes("  -d ")) ?? "";
    const json = dashD.replace(/^ {2}-d /, "").replace(/^'|'$/g, "").replace(/'\\''/g, "'");
    assert.deepEqual(JSON.parse(json), { s: "quotes ' and \" plus 中文" });
  });
});

describe("fetch snippets", () => {
  it("mirrors urlencoded mode with URLSearchParams", () => {
    const snippet = buildFetchSnippet({ ...base, mode: "urlencoded", keyLocation: "body" });
    const expected = [
      `const res = await fetch("https://form-like.com/api/endpoint/fl_form1", {`,
      `  method: "POST",`,
      `  headers: { "Content-Type": "application/x-www-form-urlencoded" },`,
      `  body: new URLSearchParams([["formlike_key", "flk_abc123"], ["name", "Ada Lovelace"], ["email", "ada@example.com"]]),`,
      `});`,
      `console.log(res.status, await res.text());`,
    ].join("\n");
    assert.equal(snippet, expected);
  });

  it("mirrors json mode with header key and JSON.stringify body", () => {
    const snippet = buildFetchSnippet({ ...base, mode: "json", keyLocation: "header" });
    assert.ok(snippet.includes(`"X-Formlike-Key": "flk_abc123"`));
    assert.ok(snippet.includes(`body: JSON.stringify({"name":"Ada Lovelace","email":"ada@example.com"}),`));
  });

  it("escapes quotes and newlines inside JS string literals", () => {
    const snippet = buildFetchSnippet({
      ...base,
      mode: "urlencoded",
      keyLocation: "header",
      key: 'key"with\nnewline',
      fields: [],
    });
    assert.ok(snippet.includes(`"X-Formlike-Key": "key\\"with\\nnewline"`));
  });

  it("carries non-ASCII literally in the URLSearchParams array", () => {
    const snippet = buildFetchSnippet({
      ...base,
      mode: "urlencoded",
      keyLocation: "body",
      fields: [{ name: "greeting", value: "grüße" }],
    });
    assert.ok(snippet.includes(`["greeting", "grüße"]`));
  });
});

describe("payloadFields", () => {
  it("form POSTs always carry the key as a body field; JSON only when placed there", () => {
    const input = { ...base, mode: "urlencoded" as const, keyLocation: "body" as const };
    const [urlBody, urlHeader, jsonHeader, jsonBody] = [
      payloadFields(input),
      payloadFields({ ...input, keyLocation: "header" }),
      payloadFields({ ...base, mode: "json" as const, keyLocation: "header" as const }),
      payloadFields({ ...base, mode: "json" as const, keyLocation: "body" as const }),
    ];
    assert.equal(urlBody[0]?.name, "formlike_key");
    // Documented form-POST style: formlike_key in the body even when a
    // header would be possible — header placement only applies to JSON.
    assert.equal(urlHeader[0]?.name, "formlike_key");
    assert.equal(jsonHeader[0]?.name, "name");
    assert.equal(jsonBody[0]?.name, "formlike_key");
  });
});
