import { hydrateIsland } from "./hydration-shared";
import { DraftEditor } from "@/app/dashboard/forms/[formId]/editor";

/**
 * Dashboard form editor island: the server route serializes exactly the
 * props FormEditorPage passes; the editor's server actions flow through the
 * /__actions bridge with unchanged semantics.
 */
type EditorProps = Parameters<typeof DraftEditor>[0];

export function DashboardFormIsland(props: EditorProps) {
  return <DraftEditor {...props} />;
}

hydrateIsland("dashboard-form", (raw) => {
  const args = raw as EditorProps;
  return <DashboardFormIsland {...args} />;
});
