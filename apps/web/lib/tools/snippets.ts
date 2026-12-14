/**
 * curl / fetch snippet generators for the endpoint tester (issue #52). They
 * mirror the two documented request styles on the endpoint-mode reference:
 * form POST with the formlike_key payload field, JSON POST with the
 * X-Formlike-Key header. Pure functions so tests assert the exact text.
 *
 * Non-ASCII values stay literal UTF-8 in JSON (valid JSON, correct bytes)
 * and are percent-encoded at send time via --data-urlencode / URLSearchParams;
 * shell-level safety comes from single-quote wrapping with '\'' for embedded
 * quotes, so values with quotes, backslashes, newlines, or CJK reproduce
 * byte-for-byte when pasted.
 */

export type BodyMode = "urlencoded" | "json";
export type KeyLocation = "body" | "header";

export interface SnippetInput {
  target: string;
  mode: BodyMode;
  key: string;
  keyLocation: KeyLocation;
  fields: { name: string; value: string }[];
}

/** POSIX single-quote escaping: the only safe way to wrap arbitrary text. */
export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** Body fields with the access key folded into its documented location. */
export function payloadFields(input: SnippetInput): { name: string; value: string }[] {
  const fields = input.fields.map((f) => ({ name: f.name, value: f.value }));
  if (input.mode === "urlencoded" || input.keyLocation === "body") {
    fields.unshift({ name: "formlike_key", value: input.key });
  }
  return fields;
}

function jsonHeaders(input: SnippetInput): string[] {
  const headers = ["Content-Type: application/json"];
  if (input.key && input.keyLocation === "header") headers.unshift(`X-Formlike-Key: ${input.key}`);
  return headers;
}

export function buildCurlSnippet(input: SnippetInput): string {
  const lines = [`curl -X POST ${shellQuote(input.target)}`];
  if (input.mode === "urlencoded") {
    lines.push(`  -H ${shellQuote("Content-Type: application/x-www-form-urlencoded")}`);
    if (input.key && input.keyLocation === "header") {
      lines.push(`  -H ${shellQuote(`X-Formlike-Key: ${input.key}`)}`);
    }
    for (const field of payloadFields(input)) {
      lines.push(`  --data-urlencode ${shellQuote(`${field.name}=${field.value}`)}`);
    }
  } else {
    for (const header of jsonHeaders(input)) {
      lines.push(`  -H ${shellQuote(header)}`);
    }
    lines.push(`  -d ${shellQuote(buildJsonBody(input))}`);
  }
  return lines.join(" \\\n");
}

/** JSON body exactly as sent: formlike_key in body when requested. */
export function buildJsonBody(input: SnippetInput): string {
  const obj: Record<string, string> = {};
  if (input.key && input.keyLocation === "body") obj.formlike_key = input.key;
  for (const field of input.fields) obj[field.name] = field.value;
  return JSON.stringify(obj);
}

export function buildFetchSnippet(input: SnippetInput): string {
  const lines: string[] = [];
  const headers: string[] = [`"Content-Type": "${input.mode === "json" ? "application/json" : "application/x-www-form-urlencoded"}"`];
  if (input.key && input.keyLocation === "header") headers.unshift(`"X-Formlike-Key": "${escapeJsString(input.key)}"`);
  lines.push(`const res = await fetch(${JSON.stringify(input.target)}, {`);
  lines.push(`  method: "POST",`);
  lines.push(`  headers: { ${headers.join(", ")} },`);
  if (input.mode === "json") {
    lines.push(`  body: JSON.stringify(${buildJsonBody(input)}),`);
  } else {
    const params = payloadFields(input)
      .map((f) => `[${JSON.stringify(f.name)}, ${JSON.stringify(f.value)}]`)
      .join(", ");
    lines.push(`  body: new URLSearchParams([${params}]),`);
  }
  lines.push(`});`);
  lines.push(`console.log(res.status, await res.text());`);
  return lines.join("\n");
}

/** Escape for a double-quoted JS string literal inside generated code. */
function escapeJsString(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r");
}
