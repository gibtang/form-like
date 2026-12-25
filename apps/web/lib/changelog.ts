/**
 * Public changelog data for /changelog — a dated, crawlable log of what
 * changed on Form-like, newest first.
 *
 * Writing rule: every entry is for everyday users. Plain sentences only —
 * no commit messages, no issue numbers, no internal jargon. Name the
 * feature the way the product names it (e.g. "Endpoint tester", "CSV").
 */

export interface ChangelogLink {
  /** Path on this site (or absolute URL) the reader can visit. */
  href: string;
  /** Short human label for the link. */
  label: string;
}

export interface ChangelogEntry {
  /** ISO date (YYYY-MM-DD) the change became visible on the site. */
  date: string;
  /** Plain-language headline, at most 70 characters. */
  title: string;
  /** One or two plain sentences: what changed and who notices. */
  summary: string;
  /** Pages where the reader can see or use the change. */
  links?: ChangelogLink[];
}

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    date: "2026-12-25",
    title: "Switch form providers with the migration converter",
    summary:
      "Paste an existing Formspree, FormSubmit or Web3Forms form to get Form-like HTML and see how each hidden field maps. Your code stays in your browser.",
    links: [{ href: "/tools/migration-converter", label: "Open the migration converter" }],
  },
  {
    date: "2026-12-25",
    title: "New tool: a form-backend pricing calculator",
    summary:
      "Enter your expected submissions per month and see what Typeform, Jotform, Tally and Form-like would really charge — including which plan each volume pushes you into and what annual billing saves. Every competitor price carries a dated verification stamp from the provider's own pricing page.",
    links: [
      { href: "/tools/pricing-calculator", label: "Open the pricing calculator" },
      { href: "/pricing", label: "Form-like pricing" },
      { href: "/web3forms-alternative", label: "Web3Forms alternative" },
      { href: "/formspree-alternative", label: "Formspree alternative" },
    ],
  },
  {
    date: "2026-12-25",
    title: "Check your email authentication records",
    summary:
      "The deliverability checker looks up SPF, DMARC and common DKIM records for your domain, then explains what is missing and how to improve the delivery of form notification email.",
    links: [{ href: "/tools/deliverability-checker", label: "Open the deliverability checker" }],
  },
  {
    date: "2026-12-21",
    title: "Deeper comparisons in our form-backend guides",
    summary:
      "The Formspree and Web3Forms alternative guides now include a side-by-side pricing, limits, spam and file-upload comparison, plus answers to the questions people ask when choosing a form backend. The guides cross-link so you can compare every option from one place.",
    links: [
      { href: "/formspree-alternative", label: "Formspree alternative" },
      { href: "/web3forms-alternative", label: "Web3Forms alternative" },
      { href: "/html-form-to-email", label: "HTML form to email" },
    ],
  },
  {
    date: "2026-12-19",
    title: "New: an open-source embed SDK for developers",
    summary:
      "Install @form-like/html and put a published form on your site with one function call — the iframe resizes itself as respondents move through the form. Dependency-free, open source, with docs and runnable examples.",
    links: [{ href: "/sdk", label: "Read the embed SDK docs" }],
  },
  {
    date: "2026-12-19",
    title: "New tool: check a form for accessibility problems",
    summary:
      "Paste the HTML of any form into the new accessibility checker and get a plain-English list of what could trip people up — missing labels, weak contrast, missing keyboard support — with a fix for each issue. Free, no signup, nothing is stored.",
    links: [{ href: "/tools/wcag-checker", label: "Open the accessibility checker" }],
  },
  {
    date: "2026-12-19",
    title: "New: free HTML form templates you can copy right now",
    summary:
      "Browse a library of ready-made form templates — contact, RSVP, job application, bug report, and more. See a live demo, copy the HTML, paste it into your site, and submissions start arriving. No signup needed, and every template includes its JSON Schema.",
    links: [{ href: "/templates", label: "Browse the form templates" }],
  },
  {
    date: "2026-12-14",
    title: "Embed your forms on any website",
    summary:
      "Put a published form straight onto your contact page, jobs page, or event signup with one copy-paste line. Respondents never leave your page, and submissions land in your dashboard as usual. Free forms carry a small “Powered by Form-like” note; Pro removes it.",
    links: [{ href: "/embed", label: "How to embed a form" }],
  },
  {
    date: "2026-12-14",
    title: "New tool: test a form endpoint before you go live",
    summary:
      "Send a real test submission to any form endpoint — Form-like or another provider's — and see the exact status, response, and a plain-English explanation if something is wrong. Copy-pasteable curl and fetch snippets included.",
    links: [{ href: "/tools/endpoint-tester", label: "Open the endpoint tester" }],
  },
  {
    date: "2026-12-12",
    title: "Turn JSON Schema into a shareable form",
    summary:
      "Paste a supported JSON Schema and get an editable, hosted form you can preview, tweak, and publish with a stable link. You can also export any form back out as JSON Schema.",
    links: [{ href: "/tools/schema-converter", label: "Open the schema converter" }],
  },
  {
    date: "2026-12-05",
    title: "Publish a form without an account",
    summary:
      "Build and publish straight away — your form keeps collecting responses while you decide. Create an account whenever you're ready, and the form moves into your dashboard with every response it has already received.",
    links: [{ href: "/create", label: "Create a form" }],
  },
  {
    date: "2026-12-03",
    title: "More reliable submission emails",
    summary:
      "Fixed how notification emails are sent so they arrive reliably, and the links inside them now always point to the right place.",
  },
  {
    date: "2026-11-17",
    title: "Use Form-like with any HTML form — no backend needed",
    summary:
      "Point a plain HTML form at Form-like and submissions arrive in your dashboard — CSV export and email notifications included. Works with static sites, no server code required.",
    links: [
      { href: "/form-backend-for-static-sites", label: "Static-site form backend" },
      { href: "/html-form-to-email", label: "HTML form to email" },
    ],
  },
  {
    date: "2026-11-15",
    title: "Simple pricing: a free plan and Pro",
    summary:
      "The free plan includes 250 submissions a month across your forms. Pro ($9.99/month) adds unlimited submissions and file uploads.",
    links: [{ href: "/pricing", label: "See pricing" }],
  },
  {
    date: "2026-11-15",
    title: "Email alerts for new submissions, on by default",
    summary:
      "New forms now email you when someone submits, with every answer included, so you don't have to watch the dashboard. You can switch notifications off for any form.",
  },
  {
    date: "2026-11-14",
    title: "Create and manage forms from your own tools",
    summary:
      "New API access: your scripts and AI assistants can create forms, publish them, and read submissions on your behalf.",
    links: [{ href: "/llms-full.txt", label: "API reference" }],
  },
  {
    date: "2026-11-14",
    title: "Build a form before creating an account",
    summary:
      "Start building right away — your draft lives in your browser, and you're only asked to sign up when you save the finished form.",
    links: [{ href: "/create", label: "Create a form" }],
  },
  {
    date: "2026-11-09",
    title: "Form-like is live",
    summary:
      "Describe the form you need in plain English and get a working draft in seconds. Refine it by chatting or editing directly, then share it with one stable link.",
    links: [
      { href: "/", label: "Home" },
      { href: "/create", label: "Create a form" },
    ],
  },
  {
    date: "2026-11-07",
    title: "Submissions dashboard with CSV export",
    summary:
      "Every published form now collects responses in one table — open any response to see the exact questions the person answered, and download everything as a CSV file. Close or archive forms when you're done collecting.",
    links: [{ href: "/dashboard", label: "Your dashboard" }],
  },
];

export interface ChangelogMonth {
  /** Human label like "December 2026". */
  label: string;
  /** That month's entries, newest first. */
  entries: ChangelogEntry[];
}

const MONTH_LABEL = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

/** Newest-first sort shared by the page and the tests. */
export function sortByDateDesc(entries: ChangelogEntry[]): ChangelogEntry[] {
  return [...entries].sort((a, b) => b.date.localeCompare(a.date));
}

/** Groups entries into month sections, newest month first. */
export function groupByMonth(entries: ChangelogEntry[]): ChangelogMonth[] {
  const months: ChangelogMonth[] = [];
  for (const entry of sortByDateDesc(entries)) {
    const label = formatMonthLabel(entry.date);
    const last = months[months.length - 1];
    if (last && last.label === label) last.entries.push(entry);
    else months.push({ label, entries: [entry] });
  }
  return months;
}

/** "December 2026" for an ISO date, in UTC. */
export function formatMonthLabel(isoDate: string): string {
  return MONTH_LABEL.format(new Date(`${isoDate.slice(0, 7)}-01T00:00:00Z`));
}

/** "December 14, 2026" for an ISO date, in UTC. */
export function formatDate(isoDate: string): string {
  return DAY_FORMAT.format(new Date(`${isoDate}T00:00:00Z`));
}
