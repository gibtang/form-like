import { defineConfig } from "vitest/config";
import path from "node:path";
import { actionsBridgePlugin } from "./islands/actions-bridge-plugin";

export default defineConfig({
  plugins: [actionsBridgePlugin(__dirname)],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      // Test-side parity runs need the same shims the worker bundle uses.
      "next/server": path.resolve(__dirname, "worker/next-shims/server.ts"),
      "next/headers": path.resolve(__dirname, "worker/next-shims/headers-client.ts"),
      "next/navigation": path.resolve(__dirname, "worker/next-shims/navigation.ts"),
      "next/dynamic": path.resolve(__dirname, "worker/next-shims/dynamic.tsx"),
      "next/cache": path.resolve(__dirname, "worker/next-shims/server.ts"),
      "server-only": path.resolve(__dirname, "worker/next-shims/server-only.ts"),
    },
  },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts?(x)"],
    // next-auth must be transformed so its next/* imports pick up the
    // worker shims' aliases (real Next internals are not testable here).
    server: {
      deps: {
        inline: ["next-auth", "@auth/core"],
      },
    },
  },
});
