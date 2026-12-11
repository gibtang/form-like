import { auth } from "@/auth";
import { newId } from "@/lib/ids";
import type { FormDefinition } from "@/lib/form-schema";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { DraftEditor } from "../dashboard/forms/[formId]/editor";
import { CreateStartPing } from "./create-start-ping";
import { appBaseUrl } from "@/lib/app-url";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Create a form",
  description:
    "Describe the form you need, shape it with a prompt, and publish it at one shareable link — free to start.",
  path: "/create",
});

const STARTER: FormDefinition = {
  title: "Untitled form",
  description: null,
  fields: [
    {
      fieldId: newId("fld_"),
      type: "short_text",
      label: "Your question",
      description: null,
      required: false,
      options: null,
      ratingMax: null,
      placeholder: null,
      conditionalRule: null,
    },
  ],
};

/**
 * Open builder: no account required. The draft lives in browser storage;
 * saving prompts anonymous visitors to create an account, then persists the
 * draft into it (see DraftEditor guest mode).
 */
export default async function CreatePage() {
  const session = await auth();
  const origin = await appBaseUrl();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <div className="flex-1">
        <DraftEditor mode="guest" authed={!!session?.user?.id} initialDefinition={STARTER} origin={origin} />
        <CreateStartPing />
      </div>
      <SiteFooter />
    </div>
  );
}
