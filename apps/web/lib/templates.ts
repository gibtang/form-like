/**
 * Public form template library (issue #68): real, working HTML form templates
 * that anyone can copy and paste — no signup. Every template points its form
 * action at a form-like endpoint URL, so pasting it into any static site plus
 * one form-like form (endpoint mode) starts collecting submissions
 * immediately. The same fields are described as JSON Schema so agents and
 * builders can reproduce the form.
 *
 * Pure data module: no imports, no DOM, safe on server and client.
 */

export interface TemplateFieldSchema {
  type: string;
  title: string;
  enum?: string[];
  items?: { type: string; enum?: string[] };
  format?: string;
  description?: string;
}

export interface FormTemplate {
  /** URL slug, used at /templates/<id>. */
  id: string;
  name: string;
  /** One-line pitch shown on the library card and page header. */
  description: string;
  category: TemplateCategory;
  /** Extra search terms for the library filter. */
  keywords: string[];
  /** Copy-pasteable standalone HTML. Action targets endpoint mode. */
  html: string;
  /** JSON Schema describing the fields the HTML posts. */
  schema: { type: "object"; properties: Record<string, TemplateFieldSchema>; required: string[] };
}

export type TemplateCategory = "Contact" | "Events" | "Work" | "Feedback" | "Signups";

export const TEMPLATE_CATEGORIES: TemplateCategory[] = ["Contact", "Events", "Work", "Feedback", "Signups"];

const ENDPOINT_BASE = "https://form-like.com/api/endpoint/YOUR_FORM_ID";
const KEY_INPUT = `<input type="hidden" name="formlike_key" value="YOUR_ACCESS_KEY">`;
/** Honeypot: must stay in the markup and stay empty (see /llms-full.txt). */
const HONEYPOT = `<input type="text" name="_formlike_hp" value="" tabindex="-1" autocomplete="off" aria-hidden="true" aria-label="Leave this field empty" style="position:absolute;left:-9999px">`;

/**
 * Minimal styling shipped inside every template so the pasted form reads as
 * a form (stacked labels, comfortable inputs) with zero dependencies.
 */
const TEMPLATE_STYLE = `<style>
form { max-width: 28rem; font: 16px/1.4 system-ui, sans-serif; color: #1a1a2e; }
form label, form legend { display: block; margin: 0.9rem 0 0.25rem; font-weight: 600; }
form input:not([type="hidden"]):not([type="radio"]), form select, form textarea {
  width: 100%; box-sizing: border-box; padding: 0.5rem 0.6rem;
  border: 1px solid #9ca3af; border-radius: 6px; font: inherit;
}
form fieldset { border: 0; padding: 0; margin: 0.9rem 0 0; }
form fieldset label { display: inline-flex; gap: 0.4rem; font-weight: 400; margin: 0.15rem 0; }
form button[type="submit"] {
  margin-top: 1.1rem; padding: 0.55rem 1.1rem; border: 0; border-radius: 6px;
  background: #4338ca; color: #fff; font: inherit; font-weight: 600; cursor: pointer;
}
</style>`;

export function templateById(id: string): FormTemplate | undefined {
  return FORM_TEMPLATES.find((template) => template.id === id);
}

function form(fields: string, label: string): string {
  return [
    TEMPLATE_STYLE,
    `<form action="${ENDPOINT_BASE}" method="POST">`,
    `  ${KEY_INPUT}`,
    fields,
    `  ${HONEYPOT}`,
    `  <button type="submit">${label}</button>`,
    `</form>`,
  ].join("\n");
}

function field(
  type: string,
  name: string,
  label: string,
  opts: { required?: boolean; id?: string; placeholder?: string; attrs?: string } = {},
): string {
  const id = opts.id ?? name;
  const required = opts.required ? ` required` : "";
  const placeholder = opts.placeholder ? ` placeholder="${opts.placeholder}"` : "";
  const attrs = opts.attrs ? ` ${opts.attrs}` : "";
  return [
    `  <label for="${id}">${label}${required ? " *" : ""}</label>`,
    `  <input type="${type}" id="${id}" name="${name}"${placeholder}${attrs}${required}>`,
  ].join("\n");
}

function textarea(name: string, label: string, opts: { required?: boolean; rows?: number; id?: string } = {}): string {
  const id = opts.id ?? name;
  const required = opts.required ? ` required` : "";
  return [
    `  <label for="${id}">${label}${opts.required ? " *" : ""}</label>`,
    `  <textarea id="${id}" name="${name}" rows="${opts.rows ?? 4}"${required}></textarea>`,
  ].join("\n");
}

function select(name: string, label: string, options: string[], opts: { required?: boolean; allowOther?: boolean } = {}): string {
  const required = opts.required ? ` required` : "";
  const optsHtml = options.map((option) => `    <option value="${option}">${option}</option>`).join("\n");
  const other = opts.allowOther ? `\n    <option value="Other">Other</option>` : "";
  return [
    `  <label for="${name}">${label}${opts.required ? " *" : ""}</label>`,
    `  <select id="${name}" name="${name}"${required}>`,
    `    <option value="">Choose one…</option>`,
    optsHtml,
    other,
    `  </select>`,
  ].join("\n");
}

function radios(name: string, legend: string, options: string[]): string {
  return [
    `  <fieldset>`,
    `    <legend>${legend} *</legend>`,
    ...options.map(
      (option, index) =>
        `    <label><input type="radio" name="${name}" value="${option}"${index === 0 ? " required" : ""}> ${option}</label>`,
    ),
    `  </fieldset>`,
  ].join("\n");
}

function properties(fields: Array<[string, TemplateFieldSchema]>): FormTemplate["schema"] {
  return { type: "object", properties: Object.fromEntries(fields), required: [] };
}

const TEMPLATE_DATA = [
  {
    id: "contact",
    name: "Contact form",
    description: "Name, email, and a message — the form every site needs.",
    category: "Contact",
    keywords: ["contact us", "get in touch", "inquiry"],
    html: form(
      [
        field("text", "name", "Your name", { required: true, placeholder: "Ada Lovelace", attrs: 'autocomplete="name"' }),
        field("email", "email", "Email", { required: true, placeholder: "you@example.com", attrs: 'autocomplete="email"' }),
        field("text", "subject", "Subject", { placeholder: "What is this about?" }),
        textarea("message", "Message", { required: true }),
      ].join("\n"),
      "Send message",
    ),
    schema: properties([
      ["name", { type: "string", title: "Your name" }],
      ["email", { type: "string", title: "Email", format: "email" }],
      ["subject", { type: "string", title: "Subject" }],
      ["message", { type: "string", title: "Message" }],
    ]),
  },
  {
    id: "feedback",
    name: "Product feedback",
    description: "Rating scale plus an open text box for what to improve.",
    category: "Feedback",
    keywords: ["customer feedback", "product survey", "rating"],
    html: form(
      [
        radios("rating", "How would you rate the product?", ["Excellent", "Good", "Fair", "Poor"]),
        field("text", "feature", "Which feature does this concern?", { placeholder: "e.g. exports" }),
        textarea("feedback", "What should we improve?", { required: true }),
        field("email", "email", "Email (optional, if you want a reply)", { attrs: 'autocomplete="email"' }),
      ].join("\n"),
      "Send feedback",
    ),
    schema: properties([
      ["rating", { type: "string", title: "Rating", enum: ["Excellent", "Good", "Fair", "Poor"] }],
      ["feature", { type: "string", title: "Feature" }],
      ["feedback", { type: "string", title: "Feedback" }],
      ["email", { type: "string", title: "Email", format: "email" }],
    ]),
  },
  {
    id: "rsvp",
    name: "Event RSVP",
    description: "Who is coming, with a plus-one count and dietary notes.",
    category: "Events",
    keywords: ["rsvp", "wedding", "party", "attending"],
    html: form(
      [
        field("text", "name", "Full name", { required: true, attrs: 'autocomplete="name"' }),
        field("email", "email", "Email", { required: true, attrs: 'autocomplete="email"' }),
        radios("attending", "Will you attend?", ["Joyfully accepts", "Regretfully declines"]),
        field("number", "guests", "Number of guests accompanying you", { attrs: 'min="0" max="5" value="0"' }),
        textarea("dietary", "Dietary needs or notes"),
      ].join("\n"),
      "Send RSVP",
    ),
    schema: properties([
      ["name", { type: "string", title: "Full name" }],
      ["email", { type: "string", title: "Email", format: "email" }],
      ["attending", { type: "string", title: "Attending", enum: ["Joyfully accepts", "Regretfully declines"] }],
      ["guests", { type: "number", title: "Guests" }],
      ["dietary", { type: "string", title: "Dietary notes" }],
    ]),
  },
  {
    id: "event-signup",
    name: "Event registration",
    description: "Sign attendees up for a talk, meetup, or webinar.",
    category: "Events",
    keywords: ["registration", "meetup", "webinar", "conference"],
    html: form(
      [
        field("text", "name", "Full name", { required: true, attrs: 'autocomplete="name"' }),
        field("email", "email", "Email", { required: true, attrs: 'autocomplete="email"' }),
        field("text", "company", "Company or affiliation", { attrs: 'autocomplete="organization"' }),
        select(
          "session",
          "Which session?",
          ["Morning workshop", "Afternoon talk", "Both"],
          { required: true },
        ),
        textarea("questions", "Questions for the speakers"),
      ].join("\n"),
      "Register",
    ),
    schema: properties([
      ["name", { type: "string", title: "Full name" }],
      ["email", { type: "string", title: "Email", format: "email" }],
      ["company", { type: "string", title: "Company" }],
      ["session", { type: "string", title: "Session", enum: ["Morning workshop", "Afternoon talk", "Both"] }],
      ["questions", { type: "string", title: "Questions" }],
    ]),
  },
  {
    id: "job-application",
    name: "Job application",
    description: "Applicant details, links, and a cover note.",
    category: "Work",
    keywords: ["careers", "hiring", "resume", "candidate"],
    html: form(
      [
        field("text", "name", "Full name", { required: true, attrs: 'autocomplete="name"' }),
        field("email", "email", "Email", { required: true, attrs: 'autocomplete="email"' }),
        field("url", "portfolio", "Portfolio or LinkedIn URL", { placeholder: "https://" }),
        select(
          "role",
          "Role you are applying for",
          ["Frontend engineer", "Backend engineer", "Designer", "Other"],
          { required: true, allowOther: true },
        ),
        textarea("cover", "Why are you a good fit?", { required: true, rows: 6 }),
      ].join("\n"),
      "Submit application",
    ),
    schema: properties([
      ["name", { type: "string", title: "Full name" }],
      ["email", { type: "string", title: "Email", format: "email" }],
      ["portfolio", { type: "string", title: "Portfolio", format: "uri" }],
      ["role", { type: "string", title: "Role", enum: ["Frontend engineer", "Backend engineer", "Designer", "Other"] }],
      ["cover", { type: "string", title: "Cover note" }],
    ]),
  },
  {
    id: "bug-report",
    name: "Bug report",
    description: "Structured report: what happened, steps, severity.",
    category: "Work",
    keywords: ["issue", "defect", "support", "technical"],
    html: form(
      [
        field("text", "reporter", "Your name", { required: true }),
        field("email", "email", "Email", { required: true, attrs: 'autocomplete="email"' }),
        field("text", "area", "Where did it happen? (page or feature)", { placeholder: "e.g. /dashboard" }),
        select("severity", "Severity", ["Blocker", "Major", "Minor", "Cosmetic"], { required: true }),
        textarea("steps", "Steps to reproduce", { required: true }),
        textarea("expected", "What did you expect to happen?"),
      ].join("\n"),
      "Report bug",
    ),
    schema: properties([
      ["reporter", { type: "string", title: "Reporter" }],
      ["email", { type: "string", title: "Email", format: "email" }],
      ["area", { type: "string", title: "Area" }],
      ["severity", { type: "string", title: "Severity", enum: ["Blocker", "Major", "Minor", "Cosmetic"] }],
      ["steps", { type: "string", title: "Steps to reproduce" }],
      ["expected", { type: "string", title: "Expected behavior" }],
    ]),
  },
  {
    id: "newsletter-signup",
    name: "Newsletter signup",
    description: "One email field — the fastest form to paste anywhere.",
    category: "Signups",
    keywords: ["subscribe", "mailing list", "email updates"],
    html: form(
      [
        field("email", "email", "Email address", { required: true, placeholder: "you@example.com", attrs: 'autocomplete="email"' }),
        field("text", "name", "First name (optional)", { attrs: 'autocomplete="given-name"' }),
        radios("frequency", "How often?", ["Weekly digest", "Monthly", "Only big news"]),
      ].join("\n"),
      "Subscribe",
    ),
    schema: properties([
      ["email", { type: "string", title: "Email", format: "email" }],
      ["name", { type: "string", title: "First name" }],
      ["frequency", { type: "string", title: "Frequency", enum: ["Weekly digest", "Monthly", "Only big news"] }],
    ]),
  },
  {
    id: "support-ticket",
    name: "Support request",
    description: "Customer support intake with plan and urgency fields.",
    category: "Contact",
    keywords: ["help", "customer service", "ticket", "troubleshooting"],
    html: form(
      [
        field("text", "name", "Your name", { required: true, attrs: 'autocomplete="name"' }),
        field("email", "email", "Email", { required: true, attrs: 'autocomplete="email"' }),
        select("topic", "Topic", ["Billing", "Account", "Technical issue", "Something else"], { required: true }),
        select("urgency", "How urgent?", ["Low", "Normal", "High"], { required: true }),
        textarea("details", "Describe the problem", { required: true, rows: 6 }),
      ].join("\n"),
      "Open ticket",
    ),
    schema: properties([
      ["name", { type: "string", title: "Name" }],
      ["email", { type: "string", title: "Email", format: "email" }],
      ["topic", { type: "string", title: "Topic", enum: ["Billing", "Account", "Technical issue", "Something else"] }],
      ["urgency", { type: "string", title: "Urgency", enum: ["Low", "Normal", "High"] }],
      ["details", { type: "string", title: "Details" }],
    ]),
  },
  {
    id: "nps-survey",
    name: "NPS survey",
    description: "The classic recommend score, plus a reason why.",
    category: "Feedback",
    keywords: ["net promoter", "nps", "survey", "satisfaction"],
    html: form(
      [
        field("number", "score", "How likely are you to recommend us? (0–10)", {
          required: true,
          attrs: 'min="0" max="10" step="1"',
        }),
        textarea("reason", "What drove your score?", { rows: 3 }),
        field("email", "email", "Email (optional)", { attrs: 'autocomplete="email"' }),
      ].join("\n"),
      "Submit survey",
    ),
    schema: properties([
      ["score", { type: "number", title: "Recommend score (0-10)", description: "0 = not at all likely, 10 = extremely likely" }],
      ["reason", { type: "string", title: "Reason" }],
      ["email", { type: "string", title: "Email", format: "email" }],
    ]),
  },
  {
    id: "volunteer-signup",
    name: "Volunteer signup",
    description: "Availability and skills for community volunteering.",
    category: "Events",
    keywords: ["volunteering", "community", "nonprofit", "helpers"],
    html: form(
      [
        field("text", "name", "Full name", { required: true, attrs: 'autocomplete="name"' }),
        field("email", "email", "Email", { required: true, attrs: 'autocomplete="email"' }),
        field("tel", "phone", "Phone (optional)", { attrs: 'autocomplete="tel"' }),
        select(
          "availability",
          "When can you help?",
          ["Weekday mornings", "Weekday evenings", "Weekends", "Flexible"],
          { required: true },
        ),
        textarea("skills", "Skills or anything we should know", { rows: 3 }),
      ].join("\n"),
      "Sign up to volunteer",
    ),
    schema: properties([
      ["name", { type: "string", title: "Full name" }],
      ["email", { type: "string", title: "Email", format: "email" }],
      ["phone", { type: "string", title: "Phone" }],
      ["availability", { type: "string", title: "Availability", enum: ["Weekday mornings", "Weekday evenings", "Weekends", "Flexible"] }],
      ["skills", { type: "string", title: "Skills" }],
    ]),
  },
  {
    id: "quote-request",
    name: "Quote request",
    description: "Project brief for services: budget, timeline, scope.",
    category: "Work",
    keywords: ["rfq", "pricing", "freelance", "estimate", "brief"],
    html: form(
      [
        field("text", "name", "Your name", { required: true, attrs: 'autocomplete="name"' }),
        field("email", "email", "Email", { required: true, attrs: 'autocomplete="email"' }),
        field("text", "company", "Company", { attrs: 'autocomplete="organization"' }),
        textarea("scope", "What do you need done?", { required: true, rows: 5 }),
        select("budget", "Budget range", ["Under $2,000", "$2,000–$10,000", "$10,000–$50,000", "Not sure yet"], { required: true }),
        field("text", "timeline", "Ideal timeline", { placeholder: "e.g. 6 weeks" }),
      ].join("\n"),
      "Request a quote",
    ),
    schema: properties([
      ["name", { type: "string", title: "Name" }],
      ["email", { type: "string", title: "Email", format: "email" }],
      ["company", { type: "string", title: "Company" }],
      ["scope", { type: "string", title: "Scope" }],
      ["budget", { type: "string", title: "Budget", enum: ["Under $2,000", "$2,000–$10,000", "$10,000–$50,000", "Not sure yet"] }],
      ["timeline", { type: "string", title: "Timeline" }],
    ]),
  },
  {
    id: "atelier-cours",
    name: "Atelier / course registration",
    description: "French-language workshop signup — shows non-ASCII labels work.",
    category: "Signups",
    keywords: ["cours", "atelier", "inscription", "course", "class", "émoji 🏺", "français"],
    html: form(
      [
        field("text", "nom", "Nom complet", { required: true, attrs: 'autocomplete="name"' }),
        field("email", "email", "Adresse e-mail", { required: true, attrs: 'autocomplete="email"' }),
        select("niveau", "Niveau souhaité", ["Débutant", "Intermédiaire", "Avancé"], { required: true }),
        textarea("message", "Un message pour l'atelier (facultatif) 🏺", { rows: 3 }),
      ].join("\n"),
      "S'inscrire",
    ),
    schema: properties([
      ["nom", { type: "string", title: "Nom complet" }],
      ["email", { type: "string", title: "Adresse e-mail", format: "email" }],
      ["niveau", { type: "string", title: "Niveau", enum: ["Débutant", "Intermédiaire", "Avancé"] }],
      ["message", { type: "string", title: "Message" }],
    ]),
  },
] as FormTemplate[];

export const FORM_TEMPLATES: FormTemplate[] = TEMPLATE_DATA.map((template) => {
  // required is derived from the markup: any input/select/textarea element
  // carrying the required attribute, in document order.
  const required = [...template.html.matchAll(/<(input|select|textarea)\b[^>]*>/g)]
    .map((tag) => (tag[0].includes("required") ? tag[0].match(/name="([^"]+)"/)?.[1] : undefined))
    .filter((name): name is string => Boolean(name) && name !== "_formlike_hp" && name !== "formlike_key");
  return { ...template, schema: { ...template.schema, required: [...new Set(required)] } };
});
