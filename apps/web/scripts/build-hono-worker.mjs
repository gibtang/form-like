// Builds the Hono Worker that replaces OpenNext for form-like:
//   1. esbuild bundles web/worker/hono.ts into .hono-dist/worker.mjs with the
//      next/* shims aliased in (the Next app source stays untouched).
//   2. Static assets (web/public images, app/globals.css) are staged into
//      .hono-dist/assets.
// Output is consumed by web/wrangler.hono.jsonc (`wrangler deploy -c ...`).
import { existsSync, mkdirSync, rmSync, cpSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { defineEnv } from "unenv";
import { cloudflare } from "@cloudflare/unenv-preset";

// The mongodb driver's CommonJS graph needs the same Node-compat layer the
// OpenNext worker used: unenv aliases what workerd lacks (fs, http,
// child_process, …) to polyfill modules, and the runtime-provided builtins
// stay external for workerd's nodejs_compat to resolve. The banner require
// maps those externals so the driver's lazy require() calls (which esbuild
// cannot rewrite to static imports) resolve at runtime instead of throwing
// "Dynamic require of … is not supported" at worker startup.
const { env: unenvEnv } = defineEnv({ presets: [cloudflare] });

// node builtins workerd provides natively; the banner require resolves them.
const NATIVE_NODE_MODULES = [
  "assert", "async_hooks", "buffer", "crypto", "diagnostics_channel", "dns",
  "events", "https", "module", "net", "os", "path", "perf_hooks", "process",
  "punycode", "querystring", "readline", "stream", "string_decoder", "timers",
  "timers/promises", "tls", "url", "util", "v8", "zlib"
];
const requireShim = [
  ...NATIVE_NODE_MODULES.map((name) => `import * as __mod_${name.replace(/[^a-z0-9]/g, "_")} from "node:${name}";`),
  `const __nodeModules = {`,
  ...NATIVE_NODE_MODULES.map((name) => `  "node:${name}": __mod_${name.replace(/[^a-z0-9]/g, "_")},`),
  `};`,
  `const require = (id) => {`,
  `  const mod = __nodeModules[id] ?? __nodeModules["node:" + id];`,
  `  if (!mod) throw new Error('Dynamic require of "' + id + '" is not supported');`,
  `  return mod.default ?? mod;`,
  `};`
].join("\n");

const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rootDir = path.resolve(webDir, "..");
const distDir = path.join(webDir, ".hono-dist");
const assetsDir = path.join(distDir, "assets");

const workerAliases = {
  "next/server": path.join(webDir, "worker", "next-shims", "server.ts"),
  "next/headers": path.join(webDir, "worker", "next-shims", "headers.ts"),
  "next/link": path.join(webDir, "worker", "next-shims", "link.tsx"),
  "next/image": path.join(webDir, "worker", "next-shims", "image.tsx"),
  "next/navigation": path.join(webDir, "worker", "next-shims", "navigation.ts"),
  "next/dynamic": path.join(webDir, "worker", "next-shims", "dynamic.tsx"),
  "next/cache": path.join(webDir, "worker", "next-shims", "server.ts"),
  "server-only": path.join(webDir, "worker", "next-shims", "server-only.ts"),
};

rmSync(path.join(distDir, "worker.mjs"), { force: true });
mkdirSync(assetsDir, { recursive: true });

const workerResult = await build({
  entryPoints: [path.join(webDir, "worker", "hono.ts")],
  outfile: path.join(distDir, "worker.mjs"),
  bundle: true,
  format: "esm",
  platform: "node",
  target: "es2022",
  jsx: "automatic",
  jsxImportSource: "react",
  alias: { ...workerAliases, ...unenvEnv.alias },
  define: { "process.env.NODE_ENV": '"production"' },
  banner: { js: requireShim },
  logLevel: "warning",
  legalComments: "none",
  external: ["@sentry/nextjs"],
});
if (workerResult.errors.length > 0) {
  console.error("worker bundle failed");
  process.exit(1);
}

// Stage the static asset tree: public/ keeps its production URLs; the
// app stylesheet is served at /globals.css (the worker document links it).
const publicDir = path.join(webDir, "public");
if (existsSync(publicDir)) {
  for (const entry of readdirSync(publicDir, { withFileTypes: true })) {
    const from = path.join(publicDir, entry.name);
    const to = path.join(assetsDir, entry.name);
    if (entry.isDirectory()) cpSync(from, to, { recursive: true });
    else cpSync(from, to);
  }
}
cpSync(path.join(webDir, "app", "globals.css"), path.join(assetsDir, "globals.css"));

// Islands bundle (client hydration entries, code-split chunks).
const viteBin = path.join(webDir, "node_modules", ".bin", "vite");
const viteResult = spawnSync(viteBin, ["build", "--config", path.join(webDir, "vite.islands.config.ts")], {
  cwd: webDir,
  stdio: "inherit"
});
if (viteResult.status !== 0) {
  console.error("island bundle failed");
  process.exit(viteResult.status ?? 1);
}

for (const file of ["worker.mjs", path.join("assets", "globals.css"), path.join("assets", "ads.txt"), path.join("assets", "hono", "public-form.js")]) {
  const full = path.join(distDir, file);
  if (!existsSync(full)) {
    console.error(`missing build output: ${file}`);
    process.exit(1);
  }
  console.log(`built ${file}`);
}
console.log("hono worker build complete: web/.hono-dist");
