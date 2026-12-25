import { hydrateIsland } from "./hydration-shared";
import { DraftEditor } from "@/app/dashboard/forms/[formId]/editor";

/**
 * Dashboard form editor island: the server route serializes exactly the
 * props FormEditorPage passes; the editor's server actions flow through the
 * /__actions bridge with unchanged semantics.
 */
export function DashboardFormIsland(props: Record<string, unknown>) {
  return <DraftEditor {...(props as never)} />;
}

hydrateIsland("dashboard-form", (raw) => <DashboardFormIsland {...(raw as Record<string, unknown>)} />);
