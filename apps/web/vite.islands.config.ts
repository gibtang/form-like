import { defineConfig } from "vite";
import path from "node:path";
import { actionsBridgePlugin } from "./islands/actions-bridge-plugin";

/**
 * Islands bundle: one entry per interactive surface, served from
 * /hono/<entry>.js. "use server" modules referenced by hydrated client
 * components resolve to actions-bridge shims via the islandsPlugin, so no
 * Next runtime ships to the browser.
 */
const webDir = __dirname;

export default defineConfig({
  plugins: [actionsBridgePlugin(__dirname, { clientStubs: true })],
  resolve: {
    alias: {
      "@": webDir,
      "next/link": path.resolve(webDir, "worker/next-shims/link.tsx"),
      "next/image": path.resolve(webDir, "worker/next-shims/image.tsx"),
      "next/navigation": path.resolve(webDir, "worker/next-shims/navigation.ts"),
      "next/headers": path.resolve(webDir, "worker/next-shims/headers-client.ts"),
      "server-only": path.resolve(webDir, "worker/next-shims/server-only.ts"),
    },
  },
  build: {
    outDir: path.join(webDir, ".hono-dist/assets/hono"),
    emptyOutDir: true,
    target: "es2022",
    minify: "esbuild",
    rollupOptions: {
      input: {
        "public-form": path.join(webDir, "islands/public-form.tsx"),
        auth: path.join(webDir, "islands/auth.tsx"),
        tools: path.join(webDir, "islands/tools.tsx"),
        "dashboard-form": path.join(webDir, "islands/dashboard-form.tsx"),
        "schema-converter": path.join(webDir, "islands/schema-converter.tsx"),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[hash].js",
      },
    },
  },
});
