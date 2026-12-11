"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { AnswerMap } from "@/lib/form-eval";
import { formDefinitionSchema, type FormDefinition } from "@/lib/form-schema";
import { FormRenderer } from "@/components/form/form-renderer";
import { publishEndpointSchemaFormAction } from "@/app/create/actions";
import { formToJsonSchema, schemaToFormDefinition } from "@/lib/schema-converter";

const DraftEditor = dynamic(
  () => import("@/app/dashboard/forms/[formId]/editor").then((module) => module.DraftEditor),
  { ssr: false },
);
const PENDING_ENDPOINT_SCHEMA = "formlike.pendingEndpointSchema";


const SAMPLE_SCHEMA = JSON.stringify({
  title: "Contact request",
  type: "object",
  properties: {
    name: { type: "string", minLength: 2, maxLength: 80 },
    email: { type: "string", format: "email" },
    department: { type: "string", enum: ["Sales", "Support", "Other"] },
    company: {
      type: "object",
      required: ["country"],
      properties: {
        country: { type: "string", minLength: 2, maxLength: 60 },
        employees: { type: "integer", minimum: 1, maximum: 100000 },
      },
    },
  },
  required: ["name", "email", "company"],
}, null, 2);

interface SchemaConverterProps {
  authed: boolean;
  origin: string;
}

export function SchemaConverter({ authed, origin }: SchemaConverterProps) {
  const [schemaText, setSchemaText] = useState("");
  const [definition, setDefinition] = useState<FormDefinition | null>(null);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [publishPending, setPublishPending] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [published, setPublished] = useState<{ formId: string; key: string } | null>(null);
  useEffect(() => {
    if (!authed) return;
    try {
      const stored = window.localStorage.getItem(PENDING_ENDPOINT_SCHEMA);
      if (!stored) return;
      const parsed = formDefinitionSchema.safeParse(JSON.parse(stored));
      if (parsed.success) {
        setDefinition(parsed.data);
        setAnswers({});
      }
      window.localStorage.removeItem(PENDING_ENDPOINT_SCHEMA);
    } catch {
      // Keep converter available when browser storage is disabled or stale.
    }
  }, [authed]);
  const exportedSchema = useMemo(
    () => definition ? JSON.stringify(formToJsonSchema(definition), null, 2) : "",
    [definition],
  );

  function convert(): void {
    setError(null);
    setEditing(false);
    setAuthRequired(false);
    setPublished(null);
    try {
      const converted = schemaToFormDefinition(schemaText);
      setDefinition(converted);
      setAnswers({});
    } catch (cause) {
      setDefinition(null);
      setAnswers({});
      setError(cause instanceof Error ? cause.message : "Schema conversion failed.");
    }
  }

  async function copySchema(): Promise<void> {
    await navigator.clipboard.writeText(exportedSchema);
    setCopied(true);
  }

  async function publishWithEndpoint(): Promise<void> {
    if (!definition || publishPending || published) return;
    setError(null);
    setAuthRequired(false);
    setPublishPending(true);
    try {
      const result = await publishEndpointSchemaFormAction(definition);
      if (result.needsAuth) {
        try {
          window.localStorage.setItem(PENDING_ENDPOINT_SCHEMA, JSON.stringify(definition));
        } catch {
          setError("Browser storage is unavailable. Sign in, then convert the schema again.");
          return;
        }
        setAuthRequired(true);
        return;
      }
      if (!result.ok || !result.formId || !result.key) {
        setError(result.issues?.map((issue) => `${issue.path}: ${issue.message}`).join("; ") ?? result.error ?? "Could not publish form.");
        return;
      }
      try {
        window.localStorage.removeItem(PENDING_ENDPOINT_SCHEMA);
      } catch {
        // The form is already live; stale local storage is harmless.
      }
      setPublished({ formId: result.formId, key: result.key });
    } catch {
      setError("Could not publish form. Try again.");
    } finally {
      setPublishPending(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <label htmlFor="json-schema-input" className="block text-sm font-semibold">JSON Schema</label>
          <textarea
            id="json-schema-input"
            value={schemaText}
            onChange={(event) => setSchemaText(event.target.value)}
            placeholder={SAMPLE_SCHEMA}
            spellCheck={false}
            className="min-h-80 w-full rounded-lg border border-[var(--border)] bg-white p-3 font-mono text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
          />
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => setSchemaText(SAMPLE_SCHEMA)} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm hover:bg-[var(--surface)]">
              Load example
            </button>
            <button type="button" onClick={convert} disabled={!schemaText.trim()} className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
              Convert schema
            </button>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Supported: object properties, nested objects (flattened), required, string/email/date, integer/number bounds,
            string enums, string-array enums, length, pattern, and item-count constraints. Unsupported keywords fail with a path.
          </p>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        </div>

        <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-lg font-semibold">Live form preview</h2>
          {definition ? (
            <FormRenderer
              definition={definition}
              answers={answers}
              onChange={(fieldId: string, value: AnswerMap[string]) => setAnswers((current) => ({ ...current, [fieldId]: value }))}
            />
          ) : (
            <p className="text-sm text-[var(--text-muted)]">Convert a schema to preview its fields and validation.</p>
          )}
        </div>
      </section>

      {definition && (
        <section className="space-y-4 rounded-xl border border-[var(--border)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Export JSON Schema</h2>
              <p className="text-sm text-[var(--text-muted)]">Required fields, enums, and supported bounds are preserved.</p>
            </div>
            <button type="button" onClick={copySchema} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm hover:bg-[var(--surface)]">
              {copied ? "Copied" : "Copy JSON Schema"}
            </button>
          </div>
          <textarea readOnly aria-label="Converted JSON Schema" value={exportedSchema} className="min-h-64 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 font-mono text-xs" />
          <div className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="text-lg font-semibold">Publish with Endpoint mode</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Sign-in is required. Publishing creates a live form, enables Endpoint mode, and shows its access key once.
            </p>
            <button
              type="button"
              onClick={publishWithEndpoint}
              disabled={publishPending || !definition || Boolean(published)}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {publishPending ? "Publishing…" : "Publish with Endpoint mode"}
            </button>
            {authRequired && (
              <div className="flex gap-3 text-sm">
                <Link href="/signup?next=%2Ftools%2Fschema-converter" className="text-[var(--accent)] hover:underline">Create account</Link>
                <Link href="/login?next=%2Ftools%2Fschema-converter" className="text-[var(--accent)] hover:underline">Sign in</Link>
              </div>
            )}
            {published && (
              <div role="status" className="space-y-2 text-sm">
                <p>Form is live. Copy access key now; it will not be shown again.</p>
                <p>Public form: <Link href={`/f/${published.formId}`} className="text-[var(--accent)] hover:underline">{origin}/f/{published.formId}</Link></p>
                <p>Endpoint: <code>{origin}/api/endpoint/{published.formId}</code></p>
                <p>Access key: <code className="break-all">{published.key}</code></p>
                <Link href={`/dashboard/forms/${published.formId}`} className="text-[var(--accent)] hover:underline">Open form dashboard</Link>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <button type="button" onClick={() => setEditing((open) => !open)} className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white">
              {editing ? "Hide editor" : "Edit and publish form"}
            </button>
            <p className="text-xs text-[var(--text-muted)]">
              Edit fields in the builder, or publish directly with Endpoint mode above.
            </p>
          </div>
          {editing && (
            <DraftEditor
              key={JSON.stringify(definition)}
              mode="guest"
              authed={authed}
              initialDefinition={definition}
              origin={origin || (typeof window === "undefined" ? "" : window.location.origin)}
            />
          )}
        </section>
      )}
    </div>
  );
}
