import { hydrateIsland } from "./hydration-shared";
import { SiteHeader } from "@/components/site-chrome";
import { EndpointTester } from "@/app/tools/endpoint-tester/endpoint-tester";
import { WcagChecker } from "@/app/tools/wcag-checker/wcag-checker";
import { PricingCalculator } from "@/app/tools/pricing-calculator/pricing-calculator";
import { DeliverabilityChecker } from "@/app/tools/deliverability-checker/checker";
import { MigrationConverter } from "@/app/tools/migration-converter/converter";

type ToolArgs = { page: "endpoint-tester" | "wcag-checker" | "pricing-calculator" | "deliverability-checker" | "migration-converter"; authed: boolean; origin: string };

function ToolIsland(args: ToolArgs) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 p-6 sm:p-8">
        {args.page === "endpoint-tester" && <EndpointTester />}
        {args.page === "wcag-checker" && <WcagChecker />}
        {args.page === "pricing-calculator" && <PricingCalculator />}
        {args.page === "deliverability-checker" && <DeliverabilityChecker />}
        {args.page === "migration-converter" && <MigrationConverter />}
      </main>
    </div>
  );
}

hydrateIsland("tools", (raw) => <ToolIsland {...(raw as ToolArgs)} />);
