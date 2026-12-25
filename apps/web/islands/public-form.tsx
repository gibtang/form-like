import { hydrateRootIfMounted } from "./hydration-shared";

/**
 * Island entry: hosted public form fill flow (/f/[formId]). The server
 * document injects <script type="module" src="/hono/public-form.js"
 * data-island-args="...">; the args are the exact props the server render
 * used, so hydration reconciles byte-exact and the fill flow reaches the
 * same POST /api/f/[formId]/submit contract.
 */
import { PublicForm } from "@/app/f/[formId]/public-form";

export function PublicFormIsland(props: { formId: string; versionId: string; definition: unknown }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center p-6">
      <PublicForm formId={props.formId} versionId={props.versionId} definition={props.definition as never} />
      <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
        Created this form?{" "}
        <a href={`/claim?form=${props.formId}`} className="text-[var(--accent)] hover:underline">
          Sign in to manage its submissions
        </a>
      </p>
    </main>
  );
}

hydrateRootIfMounted("public-form", (raw) => {
  const args = raw as { formId: string; versionId: string; definition: unknown };
  return <PublicFormIsland formId={args.formId} versionId={args.versionId} definition={args.definition} />;
});
