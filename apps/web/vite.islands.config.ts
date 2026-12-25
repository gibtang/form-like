import { defineConfig } from "vite";
import path from "node:path";

/**
 * Islands bundle: one entry per interactive surface, served from
 * /hono/<entry>.js. "use server" modules referenced by hydrated client
 * components resolve to actions-bridge shims via the islandsPlugin, so no
 * Next runtime ships to the browser.
 */
const webDir = __dirname;

const ACTION_SHIMS: Record<string, string> = {
  "app/(auth)/actions": "auth-actions",
  "app/create/actions": "create-actions",
  "app/dashboard/actions": "dashboard-actions",
  "app/dashboard/forms/[formId]/endpoint-actions": "endpoint-actions",
  "app/dashboard/forms/[formId]/form-settings-actions": "form-settings-actions",
  "app/dashboard/forms/[formId]/lifecycle-actions": "lifecycle-actions",
  "app/dashboard/settings/billing-actions": "billing-actions",
  "app/dashboard/forms/[formId]/submissions/[submissionId]/actions": "submission-actions",
};

const NODE_ONLY_LIBS = ["lib/crypto"];

const islandsPlugin = {
  name: "formlike-actions-bridge",
  enforce: "pre" as const,
  resolveId(id: string, importer: string | undefined) {
    const stripped = id.replace(/\.(ts|tsx)$/, "");
    for (const lib of NODE_ONLY_LIBS) {
      if (stripped.endsWith(lib)) {
        return path.resolve(webDir, "islands", "shims", "crypto.ts");
      }
    }
    if (!importer) return null;
    if (!id.endsWith("actions")) return null;
    // The "use server" modules are always relative imports of an actions.ts
    // file; resolve against the importer and match registry keys.
    const absolute = path.resolve(path.dirname(importer), id);
    for (const [modulePath, shim] of Object.entries(ACTION_SHIMS)) {
      if (absolute.endsWith(modulePath)) {
        return path.resolve(webDir, "islands", "shims", `${shim}.ts`);
      }
    }
    return null;
  },
};

export default defineConfig({
  plugins: [islandsPlugin],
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
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[hash].js",
      },
    },
  },
});
