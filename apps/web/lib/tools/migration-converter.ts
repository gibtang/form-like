export type MigrationBackend = "Formspree" | "FormSubmit" | "Web3Forms" | "Unknown backend";
export type FieldDisposition = "mapped" | "needs setting" | "replaced" | "dropped";

export interface MappingRow {
  source: string;
  target: string | null;
  disposition: FieldDisposition;
  note: string;
}

export interface ParsedField {
  tag: "input" | "textarea" | "select" | "button";
  type: string;
  name: string;
  value: string;
  required: boolean;
  placeholder: string;
}

export interface MigrationResult {
  backend: MigrationBackend;
  html: string;
  mappings: MappingRow[];
}

const FIELD_MAPPINGS: Record<string, { target: string | null; disposition: FieldDisposition; note: string }> = {
  _redirect: { target: "formlike_redirect", disposition: "mapped", note: "Form-like redirects after a successful submission." },
  _honey: { target: "_formlike_hp", disposition: "mapped", note: "Mapped to Form-like's hidden honeypot field." },
  _gotcha: { target: "_formlike_hp", disposition: "mapped", note: "Mapped to Form-like's hidden honeypot field." },
  _replyto: { target: "_replyto", disposition: "mapped", note: "Reply-to field is supported." },
  _subject: { target: null, disposition: "needs setting", note: "Set the notification subject in your Form-like form settings." },
  from_name: { target: null, disposition: "needs setting", note: "Set the sender name in your Form-like notification settings." },
  _cc: { target: null, disposition: "needs setting", note: "Configure additional recipients in notification settings." },
  _captcha: { target: null, disposition: "dropped", note: "Provider-specific CAPTCHA setting; configure spam protection for your Form-like form." },
  access_key: { target: null, disposition: "replaced", note: "Remove this provider key and replace it with the Form-like access key." },
  _next: { target: "formlike_redirect", disposition: "mapped", note: "Form-like redirects after a successful submission." },
  _autoresponse: { target: null, disposition: "needs setting", note: "Configure the autoresponder message in your Form-like notification settings." },
  _template: { target: null, disposition: "dropped", note: "Provider-specific email template; pick one in your Form-like dashboard." },
  redirect: { target: "formlike_redirect", disposition: "mapped", note: "Form-like redirects after a successful submission." },
  replyto: { target: "_replyto", disposition: "mapped", note: "Reply-to field is supported." },
  botcheck: { target: "_formlike_hp", disposition: "mapped", note: "Mapped to Form-like's hidden honeypot field." },
  ccemail: { target: null, disposition: "needs setting", note: "Configure additional recipients in notification settings." },
  recaptcha_response: { target: null, disposition: "dropped", note: "Provider-specific CAPTCHA setting; configure spam protection for your Form-like form." },
  webhook: { target: null, disposition: "needs setting", note: "Configure integrations such as webhooks in your Form-like dashboard." },
  _formlike_hp: { target: "_formlike_hp", disposition: "mapped", note: "Form-like honeypot field is already correct." },
  formlike_redirect: { target: "formlike_redirect", disposition: "mapped", note: "Form-like redirect field is already correct." },
  formlike_key: { target: "formlike_key", disposition: "replaced", note: "Replace with your Form-like access key." },
};

export function detectMigrationBackend(action: string): MigrationBackend {
  let url: URL;
  try {
    url = new URL(action);
  } catch {
    return "Unknown backend";
  }
  const host = url.hostname.toLowerCase();
  if ((host === "formspree.io" || host.endsWith(".formspree.io")) && /^\/f\/[^/]+/.test(url.pathname)) return "Formspree";
  if ((host === "formsubmit.co" || host.endsWith(".formsubmit.co"))) return "FormSubmit";
  if ((host === "api.web3forms.com" || host.endsWith(".web3forms.com")) && /\/submit\/?$/.test(url.pathname)) return "Web3Forms";
  return "Unknown backend";
}

export function mappingForField(name: string): MappingRow {
  const mapping = FIELD_MAPPINGS[name.toLowerCase()];
  if (mapping) return { source: name, ...mapping };
  return { source: name, target: name, disposition: "mapped", note: "Kept as a regular form field." };
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderField(field: ParsedField, name: string): string {
  const attrs: string[] = [];
  if (field.tag === "input" || field.tag === "button") attrs.push(`type="${escapeAttribute(field.type || (field.tag === "button" ? "submit" : "text"))}"`);
  attrs.push(`name="${escapeAttribute(name)}"`);
  if (field.value) attrs.push(`value="${escapeAttribute(field.value)}"`);
  if (field.placeholder) attrs.push(`placeholder="${escapeAttribute(field.placeholder)}"`);
  if (field.required) attrs.push("required");
  return `<${field.tag} ${attrs.join(" ")}${field.tag === "input" ? ">" : `>${escapeAttribute(field.value)}</${field.tag}>`}`;
}

export function buildMigrationResult(action: string, fields: ParsedField[], formId = "YOUR_FORM_ID", accessKey = "YOUR_ACCESS_KEY"): MigrationResult {
  const backend = detectMigrationBackend(action);
  const mappings = fields.map((field) => mappingForField(field.name || "(unnamed field)"));
  const seenTargets = new Set<string>();
  const emittedFields = fields.flatMap((field) => {
    if (field.type.toLowerCase() === "hidden" && ["access_key", "formlike_key"].includes(field.name.toLowerCase())) return [];
    const mapping = mappingForField(field.name);
    if (mapping.disposition === "dropped" || mapping.disposition === "needs setting" || mapping.disposition === "replaced") return [];
    if (mapping.target === "_formlike_hp") {
      if (seenTargets.has("_formlike_hp")) return [];
      seenTargets.add("_formlike_hp");
      return ['<input type="hidden" name="_formlike_hp">'];
    }
    if (seenTargets.has(mapping.target ?? field.name)) return [];
    seenTargets.add(mapping.target ?? field.name);
    return [renderField(field, mapping.target ?? field.name)];
  });
  const html = `<form action="https://form-like.com/api/endpoint/${escapeAttribute(formId)}" method="POST">\n  <input type="hidden" name="formlike_key" value="${escapeAttribute(accessKey)}">${emittedFields.length ? `\n  ${emittedFields.join("\n  ")}` : ""}\n  <button type="submit">Send</button>\n</form>`;
  return { backend, html, mappings, };
}

export const MIGRATION_FIELD_MAPPINGS = FIELD_MAPPINGS;
