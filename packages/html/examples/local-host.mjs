#!/usr/bin/env node
/**
 * Runnable example 3: local dev host with the SDK talking to a local
 * form-like instance. No dependencies — Node's stdlib serves the page.
 *
 *   1. Run the form-like dev server (apps/web, default port 3000).
 *   2. node examples/local-host.mjs
 *   3. Open http://localhost:4173 — the iframe embeds via http://localhost:3000
 *      (the SDK allows plain http only for localhost).
 */

import { createServer } from "node:http";

const FORMLIKE_ORIGIN = process.env.FORMLIKE_ORIGIN ?? "http://localhost:3000";
const FORM_ID = process.env.FORM_ID ?? "frm_0123456789abcdef0123456789abcdef";
const PORT = process.env.PORT ?? 4173;

const page = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>@form-like/html — local host</title></head>
  <body style="font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:3rem auto">
    <h1>Local embed host</h1>
    <div id="form"></div>
    <script type="module">
      import { embedForm } from "/node_modules/@form-like/html/src/index.js";
      embedForm({ formId: "${FORM_ID}", baseUrl: "${FORMLIKE_ORIGIN}", target: "#form" });
    </script>
  </body>
</html>`;

createServer((req, res) => {
  if (req.url === "/node_modules/@form-like/html/src/index.js") {
    res.writeHead(200, { "content-type": "text/javascript" });
    // In a real install this file comes from node_modules; in this example we
    // serve the sibling checkout.
    import("node:fs").then(({ readFileSync }) => {
      res.end(readFileSync(new URL("../src/index.js", import.meta.url)));
    });
    return;
  }
  res.writeHead(200, { "content-type": "text/html" });
  res.end(page);
}).listen(PORT, () => {
  console.log(`Embed host running: http://localhost:${PORT} (form-like at ${FORMLIKE_ORIGIN})`);
});
