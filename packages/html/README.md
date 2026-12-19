# @form-like/html

Dependency-free embed SDK for [Form-like](https://form-like.com): put a published form on any page with one function call, and let the iframe resize itself over `postMessage`. Plain ES modules, zero dependencies, hand-written type declarations — no build step.

- Docs on the web: **https://form-like.com/sdk**
- Guide without the SDK (plain iframe): https://form-like.com/embed

## Install

```bash
npm install @form-like/html
# or
pnpm add @form-like/html
```

Or skip the installer and import from any npm CDN:

```html
<script type="module">
  import { embedForm } from "https://esm.sh/@form-like/html";
  embedForm({ formId: "frm_0123456789abcdef0123456789abcdef" });
</script>
```

## Quick start

```js
import { embedForm } from "@form-like/html";

const form = embedForm({
  formId: "frm_0123456789abcdef0123456789abcdef", // from your dashboard link /f/<formId>
  target: "#contact-form", // any CSS selector or element; defaults to document.body
  height: 600,             // initial height; auto-grows with the form
});

// Later, on route change / unmount:
form.destroy();
```

## API

| Signature | Behavior |
| --- | --- |
| `embedForm(options)` | Creates the iframe, mounts it, starts auto-resize. Returns `{ iframe, destroy() }`. |
| `options.formId` | Published form id (`frm_` + 32 hex chars). Invalid ids throw — see Security. |
| `options.target` | Container element or CSS selector (default `document.body`). |
| `options.baseUrl` | Form-like origin (default `https://form-like.com`). Must be a bare `https:` origin; `http:` allowed only for localhost. |
| `options.height` | Initial iframe height in px (default 600). |
| `options.title` | Accessible iframe title (default `Form — powered by Form-like`). |
| `options.autoResize` | `false` skips the postMessage listener (default `true`). |
| `handle.destroy()` | Removes the listener and the iframe. Idempotent. |
| `embedUrl(formId, options?)` | Just the validated iframe `src`. Throws on invalid input. |
| `iframeSnippet(formId, options?)` | The no-JS static iframe snippet as a string (same shape the `/embed` page shows). |
| `parseResizeMessage(data)` | Parses a `formlike:resize` payload → integer height, or `null` when the payload isn't one. |

## How auto-resize works

The embedded page (`form-like.com/embed/<formId>`) posts
`{ source: "form-like", type: "formlike:resize", height }` to `window.parent`
whenever its rendered height changes. The SDK honors a message only when
`event.origin` matches the embed origin and the payload matches that exact
shape; everything else is ignored. Only a height number ever crosses the
boundary. Custom hosts can reuse `parseResizeMessage` to stay in lockstep.

## Security

- **Form ids are strictly validated** (`frm_` + 32 lowercase hex chars) before
  they are placed in the URL, so the embed URL can never become a
  `javascript:` URL, a different path, or carry injected attributes. Invalid
  input throws `TypeError`; nothing is sanitized or escaped.
- **Base URLs must be bare https origins** (`http` only for localhost
  development); usernames, paths, query strings, and hashes are rejected.
- **Resize messages are origin-checked** and shape-checked on both sides; the
  embedded sender posts to `targetOrigin "*"` because the iframe cannot know
  the host's origin, and the payload carries only a height.

## Examples

Runnable examples live in [`examples/`](./examples):

1. [`static-page.html`](./examples/static-page.html) — script-tag CDN host with auto-resize.
2. [`no-js-iframe.html`](./examples/no-js-iframe.html) — plain iframe, no JavaScript.
3. [`local-host.mjs`](./examples/local-host.mjs) — zero-dependency Node host for local form-like dev servers.

## Development

```bash
pnpm install                       # at the repository root
cd packages/html
../../apps/web/node_modules/.bin/tsx --test test/embed.test.ts
```

The tests stub a minimal DOM (no jsdom) and cover the resize handshake,
XSS-safe URL construction, and teardown.

## Versioning & support

Semver. Current line: `0.1.x`. Breaking changes bump the major and are listed
in the [site changelog](https://form-like.com/changelog). File issues at
https://github.com/gibtang/form-like/issues (Apache-2.0).
