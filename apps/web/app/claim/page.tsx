import { auth } from "@/auth";
import { isId } from "@/lib/ids";
import { SiteHeader, SiteFooter } from "@/components/site-chrome";
import { ClaimRunner } from "./claim-runner";

export const metadata = { title: "Claim your form", robots: { index: false } };

/**
 * Claim landing (issue #49): signs the guest creator's browser-stored claim
 * keys into the current account. Reached from the post-publish panel's
 * sign-up/sign-in buttons and the public form's "manage submissions" link.
 */
export default async function ClaimPage({ searchParams }: { searchParams: Promise<{ form?: string }> }) {
  const { form } = await searchParams;
  const session = await auth();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <div className="flex-1">
        <ClaimRunner authed={!!session?.user?.id} formParam={isId("frm_", form) ? form : null} />
      </div>
      <SiteFooter />
    </div>
  );
}
