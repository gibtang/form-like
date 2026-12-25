import { hydrateIsland } from "./hydration-shared";
import { SiteHeader } from "@/components/site-chrome";
import { SchemaConverter } from "@/app/tools/schema-converter/schema-converter";

type Args = { authed: boolean; origin: string };

export function SchemaConverterIsland(args: Args) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 p-6 sm:p-8">
        <header className="max-w-3xl space-y-2">
          <h1 className="text-3xl font-bold">Convert JSON Schema to a hosted form</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Paste a supported JSON Schema subset, preview a working form, then edit and publish it with Form-like.
            Export the form definition as JSON Schema for client-side validation or reuse.
          </p>
        </header>
        <SchemaConverter authed={args.authed} origin={args.origin} />
      </main>
    </div>
  );
}

hydrateIsland("schema-converter", (raw) => <SchemaConverterIsland {...(raw as Args)} />);
