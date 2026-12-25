import { isNextNotFoundError, isNextRedirectError } from "./route-types";

/**
 * Server side of the actions bridge: "use server" modules stay the single
 * source of truth; hydrated client components call them through POST
 * /__actions?m=<key>&f=<export>. The request runs inside the normal
 * request scope, so actions keep using auth(), the db scope and redirect()
 * unchanged. Redirects travel back as {__redirect} for the client shim.
 */
import * as authActions from "../app/(auth)/actions";
import * as createActions from "../app/create/actions";
import * as dashboardActions from "../app/dashboard/actions";
import * as endpointActions from "../app/dashboard/forms/[formId]/endpoint-actions";
import * as formSettingsActions from "../app/dashboard/forms/[formId]/form-settings-actions";
import * as lifecycleActions from "../app/dashboard/forms/[formId]/lifecycle-actions";
import * as billingActions from "../app/dashboard/settings/billing-actions";
import * as submissionActions from "../app/dashboard/forms/[formId]/submissions/[submissionId]/actions";

export const ACTION_MODULES = {
  "app/(auth)/actions": authActions,
  "app/create/actions": createActions,
  "app/dashboard/actions": dashboardActions,
  "app/dashboard/forms/[formId]/endpoint-actions": endpointActions,
  "app/dashboard/forms/[formId]/form-settings-actions": formSettingsActions,
  "app/dashboard/forms/[formId]/lifecycle-actions": lifecycleActions,
  "app/dashboard/settings/billing-actions": billingActions,
  "app/dashboard/forms/[formId]/submissions/[submissionId]/actions": submissionActions,
} as const;

export type ActionModuleKey = keyof typeof ACTION_MODULES;

export async function runServerAction(
  moduleKey: string,
  exportName: string,
  formData: FormData | null,
  args: unknown[],
): Promise<Response> {
  const modules = ACTION_MODULES as Record<string, Record<string, unknown>>;
  const module = modules[moduleKey];
  const fn = module?.[exportName];
  if (typeof fn !== "function") {
    return Response.json({ __error: "Unknown action" }, { status: 404 });
  }
  try {
    const callArgs = formData ? [args[0], formData] : args;
    const value = await (fn as (...a: unknown[]) => Promise<unknown>)(...callArgs);
    return Response.json({ ok: true, value: value ?? null });
  } catch (error) {
    if (isNextRedirectError(error)) {
      const location = (error as Error & { digest?: string }).digest?.split(";")[1];
      if (location) return Response.json({ ok: true, __redirect: location });
    }
    if (isNextNotFoundError(error)) {
      return Response.json({ __error: "NOT_FOUND" }, { status: 404 });
    }
    console.error("[actions-bridge]", moduleKey, exportName, error);
    return Response.json({ __error: "Something went wrong. Try again." }, { status: 500 });
  }
}
