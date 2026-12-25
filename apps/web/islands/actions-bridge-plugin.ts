import path from "node:path";

/**
 * Shared resolveId plugin: in the browser/islands graph every "use server"
 * actions module resolves to its actions-bridge shim. Used by the vite
 * islands build and the vitest config (editor/converter hydration tests
 * exercise the real client components without the server graph).
 */
export const ACTION_SHIMS: Record<string, string> = {
  "app/(auth)/actions": "auth-actions",
  "app/create/actions": "create-actions",
  "app/dashboard/actions": "dashboard-actions",
  "app/dashboard/forms/[formId]/endpoint-actions": "endpoint-actions",
  "app/dashboard/forms/[formId]/form-settings-actions": "form-settings-actions",
  "app/dashboard/forms/[formId]/lifecycle-actions": "lifecycle-actions",
  "app/dashboard/settings/billing-actions": "billing-actions",
  "app/dashboard/forms/[formId]/submissions/[submissionId]/actions": "submission-actions",
};

export function actionsBridgePlugin(webDir: string, opts: { clientStubs?: boolean } = {}) {
  return {
    name: "formlike-actions-bridge",
    enforce: "pre" as const,
    resolveId(id: string, importer: string | undefined) {
      if (opts.clientStubs) {
        const stripped = id.replace(/\.(ts|tsx)$/, "");
        for (const lib of ["lib/crypto"]) {
          if (stripped.endsWith(lib)) {
            return path.resolve(webDir, "islands", "shims", "crypto.ts");
          }
        }
      }
      if (!importer) return null;
      if (!id.endsWith("actions")) return null;
      const absolute = path.resolve(path.dirname(importer), id);
      for (const [modulePath, shim] of Object.entries(ACTION_SHIMS)) {
        if (absolute.endsWith(modulePath)) {
          return path.resolve(webDir, "islands", "shims", `${shim}.ts`);
        }
      }
      return null;
    },
  };
}
