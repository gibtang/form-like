/**
 * @form-like/html — dependency-free embed SDK for Form-like (issue #70).
 *
 * Embeds a published Form-like form into any web page via an iframe and
 * keeps the iframe sized to the form via the `formlike:resize` postMessage
 * handshake the embedded page sends. Plain ES module, zero dependencies,
 * runs in any browser — no build step required.
 *
 * Security model:
 * - Form ids are strictly validated (`frm_` + 32 hex chars), so the embed
 *   URL can never be turned into a `javascript:`/data URL or a different
 *   path — the only variable part of the URL is a checked token.
 * - Base URLs must be `https:` (plain `http:` is allowed only for
 *   localhost), so the iframe always points at a real origin.
 * - Resize messages are only honored when `event.origin` matches the
 *   embed origin, and only when the payload matches the documented shape
 *   `{ source: "form-like", type: "formlike:resize", height: <int> }`.
 */

export const DEFAULT_BASE_URL = "https://form-like.com";

/** The embedded page posts this message type; see app/embed/[formId]. */
export const RESIZE_MESSAGE_TYPE = "formlike:resize";
export const RESIZE_MESSAGE_SOURCE = "form-like";

/** Published form ids are `frm_` followed by 32 lowercase hex chars. */
const FORM_ID_PATTERN = /^frm_[0-9a-f]{32}$/;

/**
 * Build the iframe src for a published form. Throws on anything that is not
 * a valid form id or not an allowed base URL — XSS-safe by construction.
 */
export function embedUrl(formId, options = {}) {
  const base = normalizeBaseUrl(options.baseUrl ?? DEFAULT_BASE_URL);
  if (typeof formId !== "string" || !FORM_ID_PATTERN.test(formId)) {
    throw new TypeError(
      `embedUrl: formId must match frm_<32 hex chars>, got ${JSON.stringify(formId)}`,
    );
  }
  return `${base}/embed/${formId}`;
}

/**
 * Accept https:// URLs (and http:// only on localhost). Returns the base
 * without trailing slashes; anything else is rejected, never sanitized.
 */
export function normalizeBaseUrl(baseUrl) {
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new TypeError(`normalizeBaseUrl: not a URL: ${JSON.stringify(baseUrl)}`);
  }
  const isLocalHttp = parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "[::1]");
  if (parsed.protocol !== "https:" && !isLocalHttp) {
    throw new TypeError(
      `normalizeBaseUrl: only https URLs are allowed (http for localhost), got ${JSON.stringify(baseUrl)}`,
    );
  }
  const onlySlashPath = /^\/+$/.test(parsed.pathname);
  if (parsed.username || parsed.password || parsed.search || parsed.hash || (!onlySlashPath && parsed.pathname !== "")) {
    throw new TypeError(
      `normalizeBaseUrl: base must be a bare origin, got ${JSON.stringify(baseUrl)}`,
    );
  }
  return parsed.origin;
}

/**
 * Parse a resize message posted by an embedded Form-like form.
 * Returns the integer height in px, or null when the payload is not a
 * Form-like resize message (callers should ignore nulls).
 */
export function parseResizeMessage(data) {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  const message = /** @type {Record<string, unknown>} */ (data);
  if (message.source !== RESIZE_MESSAGE_SOURCE) return null;
  if (message.type !== RESIZE_MESSAGE_TYPE) return null;
  const height = message.height;
  if (typeof height !== "number" || !Number.isFinite(height) || height < 0) return null;
  return Math.ceil(height);
}

/** The no-JS fallback: a plain, statically sized iframe snippet. */
export function iframeSnippet(formId, options = {}) {
  const height = options.height ?? 600;
  const title = options.title ?? "Form — powered by Form-like";
  return [
    `<iframe`,
    `  src="${embedUrl(formId, options)}"`,
    `  width="100%"`,
    `  height="${height}"`,
    `  style="border:0;border-radius:12px;background:#ffffff"`,
    `  loading="lazy"`,
    `  title="${title}"`,
    `></iframe>`,
  ].join("\n");
}

/**
 * Embed a published form and start auto-resizing. Returns a handle with a
 * `destroy()` that removes the listener and the iframe. Safe to call more
 * than once; never throws on teardown.
 *
 * @param {object} options
 * @param {string} options.formId Published form id (`frm_…`) from your dashboard link.
 * @param {string | HTMLElement} [options.target] Container element or CSS selector. Defaults to document.body.
 * @param {string} [options.baseUrl] Form-like origin; defaults to https://form-like.com.
 * @param {number} [options.height=600] Initial iframe height in px.
 * @param {string} [options.title] Accessible iframe title.
 * @param {boolean} [options.autoResize=true] Grow/shrink with the form via postMessage.
 * @param {Document} [options._doc] DOM to mount into (defaults to globalThis.document; for tests).
 * @param {Window} [options._win] Window to listen on (defaults to globalThis.window; for tests).
 * @returns {{ iframe: HTMLIFrameElement, destroy: () => void }}
 */
export function embedForm(options) {
  const {
    formId,
    target = null,
    baseUrl = DEFAULT_BASE_URL,
    height = 600,
    title = "Form — powered by Form-like",
    autoResize = true,
    _doc = globalThis.document,
    _win = globalThis.window,
  } = options ?? {};

  if (!_doc || !_win) {
    throw new TypeError("embedForm: no DOM available — pass target/_doc/_win in non-browser environments.");
  }

  const src = embedUrl(formId, { baseUrl });
  const embedOrigin = new URL(src).origin;

  const container = resolveTarget(target, _doc);
  const iframe = _doc.createElement("iframe");
  iframe.setAttribute("src", src);
  iframe.setAttribute("width", "100%");
  iframe.setAttribute("height", String(height));
  iframe.setAttribute("title", title);
  iframe.setAttribute("loading", "lazy");
  iframe.setAttribute("frameborder", "0");
  iframe.style.border = "0";
  iframe.style.borderRadius = "12px";
  iframe.style.background = "#ffffff";
  iframe.style.width = "100%";
  container.appendChild(iframe);

  function onMessage(event) {
    if (event.origin !== embedOrigin) return;
    const parsed = parseResizeMessage(event.data);
    if (parsed === null) return;
    iframe.style.height = `${parsed}px`;
    iframe.setAttribute("height", String(parsed));
  }

  if (autoResize) _win.addEventListener("message", onMessage);

  return {
    iframe,
    destroy() {
      if (autoResize) _win.removeEventListener("message", onMessage);
      iframe.remove();
    },
  };
}

function resolveTarget(target, doc) {
  if (target == null) return doc.body;
  if (typeof target === "string") {
    const found = doc.querySelector(target);
    if (!found) throw new TypeError(`embedForm: no element matches ${JSON.stringify(target)}`);
    return found;
  }
  return target;
}
