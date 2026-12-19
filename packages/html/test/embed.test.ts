import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_BASE_URL,
  RESIZE_MESSAGE_TYPE,
  RESIZE_MESSAGE_SOURCE,
  embedUrl,
  normalizeBaseUrl,
  parseResizeMessage,
  iframeSnippet,
  embedForm,
} from "../src/index.js";

const VALID_ID = "frm_" + "a1b2c3d4".repeat(4); // frm_ + 32 hex

/** Minimal DOM stub: just enough for embedForm — no jsdom dependency. */
function fakeDom() {
  const children: Array<Record<string, unknown>> = [];
  const listeners = new Map<string, Array<(event: unknown) => void>>();
  const win: Record<string, unknown> = {
    addEventListener: (type: string, fn: (event: unknown) => void) => {
      listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    },
    removeEventListener: (type: string, fn: (event: unknown) => void) => {
      listeners.set(type, (listeners.get(type) ?? []).filter((existing) => existing !== fn));
    },
  };
  const iframe: Record<string, unknown> = {
    attrs: {} as Record<string, string>,
    style: {} as Record<string, string>,
    setAttribute(name: string, value: string) {
      iframe.attrs[name] = value;
    },
    remove() {
      children.splice(children.indexOf(iframe), 1);
    },
  };
  const doc: Record<string, unknown> = {
    body: {
      children,
      appendChild(child: unknown) {
        children.push(child);
      },
    },
    createElement() {
      return iframe;
    },
  };
  const dispatch = (type: string, event: unknown) => {
    for (const fn of listeners.get(type) ?? []) fn(event);
  };
  return { win, doc, iframe, children, dispatch };
}

describe("embedUrl — XSS-safe URL construction", () => {
  it("builds the canonical embed URL for a valid form id", () => {
    assert.equal(embedUrl(VALID_ID), `https://form-like.com/embed/${VALID_ID}`);
    assert.equal(embedUrl(VALID_ID, { baseUrl: "http://localhost:3000" }), `http://localhost:3000/embed/${VALID_ID}`);
  });

  it("rejects protocol/attribute injection attempts in the form id", () => {
    const attacks = [
      'javascript:alert(1)"',
      "frm_XXXX",
      "frm_a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4/../../admin",
      "frm_a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4?next=//evil.example",
      "frm_a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4#frag",
      "FRM_a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4",
      "frm_a1b2c3d4a1b2c3d4a1b2c3d4a1b2c3d4x",
      "",
      "null",
      42,
    ];
    for (const attack of attacks) {
      assert.throws(() => embedUrl(attack as never), TypeError, `expected rejection: ${attack}`);
    }
  });

  it("caps the id at exactly 33 characters so nothing can be appended", () => {
    assert.throws(() => embedUrl(VALID_ID + "0"), TypeError);
  });

  it("rejects non-https base URLs and base URLs with paths", () => {
    for (const bad of [
      "http://form-like.com",
      "ftp://form-like.com",
      "javascript:alert(1)",
      "https://form-like.com/app/",
      "https://form-like.com?x=1",
      "https://user:pass@form-like.com",
      "//form-like.com",
      "not a url",
      "",
    ]) {
      assert.throws(() => embedUrl(VALID_ID, { baseUrl: bad }), TypeError, `expected rejection: ${bad}`);
    }
    // localhost http is the documented dev exception
    assert.equal(normalizeBaseUrl("http://127.0.0.1:8787/"), "http://127.0.0.1:8787");
    assert.equal(normalizeBaseUrl("https://form-like.com///"), "https://form-like.com");
  });

  it("exposes the production default", () => {
    assert.equal(DEFAULT_BASE_URL, "https://form-like.com");
  });
});

describe("parseResizeMessage — handshake payload validation", () => {
  const message = (overrides: Record<string, unknown> = {}) => ({
    source: RESIZE_MESSAGE_SOURCE,
    type: RESIZE_MESSAGE_TYPE,
    height: 420,
    ...overrides,
  });

  it("accepts the documented payload and returns an integer height", () => {
    assert.equal(parseResizeMessage(message()), 420);
    assert.equal(parseResizeMessage(message({ height: 419.6 })), 420);
    assert.equal(parseResizeMessage(message({ height: 0 })), 0);
  });

  it("rejects wrong shape: foreign sources/types, non-numeric and negative heights", () => {
    assert.equal(parseResizeMessage(message({ source: "evil" })), null);
    assert.equal(parseResizeMessage(message({ type: "resize" })), null);
    assert.equal(parseResizeMessage(message({ height: "420" })), null);
    assert.equal(parseResizeMessage(message({ height: NaN })), null);
    assert.equal(parseResizeMessage(message({ height: -1 })), null);
    assert.equal(parseResizeMessage(message({ height: Infinity })), null);
    assert.equal(parseResizeMessage(undefined), null);
    assert.equal(parseResizeMessage(null), null);
    assert.equal(parseResizeMessage("formlike:resize:420"), null);
    assert.equal(parseResizeMessage(["form-like", RESIZE_MESSAGE_TYPE, 420]), null);
    assert.equal(parseResizeMessage({}), null);
  });
});

describe("embedForm — resize handshake against a stub DOM", () => {
  it("mounts the iframe with the validated src and initial height", () => {
    const dom = fakeDom();
    const { iframe } = embedForm({ formId: VALID_ID, _doc: dom.doc, _win: dom.win });
    assert.equal(iframe.attrs.src, `https://form-like.com/embed/${VALID_ID}`);
    assert.equal(iframe.attrs.height, "600");
    assert.equal(iframe.style.height, undefined); // inline height only set on resize
    assert.deepEqual(dom.children, [iframe]);
  });

  it("applies heights from same-origin resize messages only", () => {
    const dom = fakeDom();
    const { iframe } = embedForm({ formId: VALID_ID, _doc: dom.doc, _win: dom.win });
    dom.dispatch("message", { origin: "https://form-like.com", data: { source: "form-like", type: "formlike:resize", height: 812 } });
    assert.equal(iframe.style.height, "812px");
    assert.equal(iframe.attrs.height, "812");
    // cross-origin message with identical payload must be ignored
    dom.dispatch("message", { origin: "https://evil.example", data: { source: "form-like", type: "formlike:resize", height: 1 } });
    assert.equal(iframe.style.height, "812px");
    // same-origin non-resize payload ignored
    dom.dispatch("message", { origin: "https://form-like.com", data: { hello: "world" } });
    assert.equal(iframe.style.height, "812px");
  });

  it("destroy() removes the listener and the iframe", () => {
    const dom = fakeDom();
    const handle = embedForm({ formId: VALID_ID, _doc: dom.doc, _win: dom.win });
    handle.destroy();
    assert.deepEqual(dom.children, []);
    dom.dispatch("message", { origin: "https://form-like.com", data: { source: "form-like", type: "formlike:resize", height: 99 } });
    assert.equal(handle.iframe.style.height, undefined);
    // teardown is idempotent
    handle.destroy();
  });

  it("autoResize: false mounts statically without any message listener", () => {
    const dom = fakeDom();
    const handle = embedForm({ formId: VALID_ID, autoResize: false, _doc: dom.doc, _win: dom.win });
    dom.dispatch("message", { origin: "https://form-like.com", data: { source: "form-like", type: "formlike:resize", height: 123 } });
    assert.equal(handle.iframe.style.height, undefined);
    handle.destroy();
  });

  it("resolves a selector target and throws on a missing one", () => {
    const dom = fakeDom();
    (dom.doc as Record<string, unknown>).querySelector = () => ({ appendChild: () => {} });
    const ok = embedForm({ formId: VALID_ID, target: "#holder", _doc: dom.doc, _win: dom.win });
    ok.destroy();
    (dom.doc as Record<string, unknown>).querySelector = () => null;
    assert.throws(
      () => embedForm({ formId: VALID_ID, target: "#missing", _doc: dom.doc, _win: dom.win }),
      TypeError,
    );
  });
});

describe("iframeSnippet — no-JS fallback", () => {
  it("renders the static iframe with escaped-free validated parts", () => {
    const snippet = iframeSnippet(VALID_ID, { height: 480 });
    assert.ok(snippet.includes(`src="https://form-like.com/embed/${VALID_ID}"`));
    assert.ok(snippet.includes('height="480"'));
    assert.ok(snippet.endsWith("></iframe>"));
    // invalid ids cannot reach the snippet at all
    assert.throws(() => iframeSnippet("<script>alert(1)</script>" as never), TypeError);
  });
});
