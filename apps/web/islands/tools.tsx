import { hydrateIsland } from "./hydration-shared";
import { SiteHeader } from "@/components/site-chrome";
import { EndpointTester } from "@/app/tools/endpoint-tester/endpoint-tester";
import { WcagChecker } from "@/app/tools/wcag-checker/wcag-checker";

type ToolArgs = { page: "endpoint-tester" | "wcag-checker"; authed: boolean; origin: string };

function ToolIsland(args: ToolArgs) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 p-6 sm:p-8">
        {args.page === "endpoint-tester" && <EndpointTester />}
        {args.page === "wcag-checker" && <WcagChecker />}
      </main>
    </div>
  );
}

hydrateIsland("tools", (raw) => <ToolIsland {...(raw as ToolArgs)} />);
