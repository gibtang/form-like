/**
 * Static WCAG form accessibility checker (issue #69). Parses pasted form HTML
 * with a small tolerant tokenizer and reports structural issues, each citing a
 * WCAG 2.x success criterion. Pure and client-side: no network, no DOM.
 */

export type WcagSeverity = "critical" | "serious" | "moderate";

export interface WcagFinding {
  rule: string;
  severity: WcagSeverity;
  criterion: string;
  message: string;
  snippet: string;
  fix: string;
}

export interface WcagAuditResult {
  findings: WcagFinding[];
  passed: boolean;
  checksRun: number;
  /** Set when the paste is empty or over the size cap. */
  error?: string;
}

export const WCAG_INPUT_LIMIT = 500_000;
export const WCAG_CHECK_COUNT = 10;

interface ElementNode {
  tag: string;
  attrs: Record<string, string>;
  /** Raw inner HTML; empty for void and self-closing elements. */
  inner: string;
  /** Enclosing elements at the point this element opens. */
  ancestors: ElementNode[];
}

const VOID_TAGS: Record<string, true> = {
  area: true, base: true, br: true, col: true, embed: true, hr: true,
  img: true, input: true, link: true, meta: true, param: true,
  source: true, track: true, wbr: true,
};

const LABEL_EXEMPT_INPUT_TYPES: Record<string, true> = {
  hidden: true, submit: true, button: true, image: true, reset: true,
};

// Personal-data fields per WCAG 2.1 §1.3.5 (Identify Input Purpose).
const AUTOCOMPLETE_NAME_HINTS = [
  "name", "email", "tel", "phone", "street-address", "postal", "zip", "organization", "company",
];

const AUTOCOMPLETE_TYPES: Record<string, true> = { text: true, email: true, tel: true };

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'/<>]+)))?/g;
  for (const match of raw.matchAll(pattern)) {
    const attrName = match[1];
    if (!attrName) continue;
    attrs[attrName.toLowerCase()] = (match[2] ?? match[3] ?? match[4] ?? "").toLowerCase();
  }
  return attrs;
}

/**
 * Tokenize HTML into elements with attributes, inner HTML, and ancestor
 * chains. Tolerant of malformed markup: unclosed elements are closed at end
 * of input, stray close tags are ignored, quoted attribute values may
 * contain ">".
 */
function parseElements(html: string): ElementNode[] {
  const elements: ElementNode[] = [];
  const open: { node: ElementNode; start: number }[] = [];
  const tagPattern = /<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>])*?)>/g;
  for (const match of html.matchAll(tagPattern)) {
    const full = match[0];
    const tag = (match[1] ?? "").toLowerCase();
    const attrRaw = match[2] ?? "";
    const start = match.index ?? 0;
    const innerStart = start + full.length;
    if (full.startsWith("</")) {
      const popIndex = open.findIndex((entry) => entry.node.tag === tag);
      if (popIndex !== -1) {
        for (let i = open.length - 1; i >= popIndex; i -= 1) {
          const entry = open[i];
          if (!entry) continue;
          entry.node.inner = html.slice(entry.start, start);
        }
        open.length = popIndex;
      }
      continue;
    }
    const node: ElementNode = {
      tag,
      attrs: parseAttrs(attrRaw),
      inner: "",
      ancestors: open.map((entry) => entry.node),
    };
    elements.push(node);
    if (!VOID_TAGS[node.tag] && !/\/\s*$/.test(attrRaw)) {
      open.push({ node, start: innerStart });
    }
  }
  for (const entry of open) {
    entry.node.inner = html.slice(entry.start);
  }
  return elements;
}

/** Visible text of inner HTML (tags stripped, img alt included). */
function innerText(inner: string): string {
  const withAlt = inner.replace(
    /<img\b[^>]*\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi,
    (_m, dq: string, sq: string, bare: string) => ` ${dq ?? sq ?? bare ?? ""} `,
  );
  return withAlt
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function snippetOf(node: ElementNode): string {
  const attrs = Object.entries(node.attrs)
    .map(([key, value]) => (value ? `${key}="${value}"` : key))
    .join(" ");
  const open = `<${node.tag}${attrs ? ` ${attrs}` : ""}>`;
  if (VOID_TAGS[node.tag]) return open;
  const inner = node.inner.length > 60 ? `${node.inner.slice(0, 57)}…` : node.inner;
  return `${open}${inner}</${node.tag}>`;
}

interface NameResolution {
  text: string;
  /** label-for | wrapping-label | aria-label | aria-labelledby */
  source: string;
}

/** Accessible-name resolution with fixed precedence, first match wins. */
function resolveAccessibleName(all: ElementNode[], node: ElementNode): NameResolution | null {
  if (node.attrs.id) {
    const label = all.find((el) => el.tag === "label" && el.attrs.for === node.attrs.id);
    const text = label ? innerText(label.inner) : "";
    if (text) return { text, source: "label-for" };
  }
  const wrapping = node.ancestors.findLast((el) => el.tag === "label");
  const wrappingText = wrapping ? innerText(wrapping.inner) : "";
  if (wrappingText) return { text: wrappingText, source: "wrapping-label" };
  if (node.attrs["aria-label"]) return { text: node.attrs["aria-label"], source: "aria-label" };
  const labelledby = node.attrs["aria-labelledby"];
  if (labelledby) {
    const ids = new Set(all.map((el) => el.attrs.id).filter(Boolean));
    if (labelledby.split(/\s+/).some((id) => ids.has(id))) {
      return { text: labelledby, source: "aria-labelledby" };
    }
  }
  return null;
}

function controlType(node: ElementNode): string {
  return node.tag === "input" ? node.attrs.type || "text" : node.tag;
}

function hasFieldsetLegend(node: ElementNode, all: ElementNode[]): boolean {
  const fieldsets = node.ancestors.filter((el) => el.tag === "fieldset");
  if (fieldsets.length === 0) return false;
  return all.some(
    (el) =>
      el.tag === "legend" &&
      innerText(el.inner).length > 0 &&
      el.ancestors.some((fs) => fieldsets.includes(fs)),
  );
}

/**
 * Audit pasted form HTML against structural WCAG rules. Deterministic:
 * findings are ordered by element position, then rule precedence.
 */
export function auditFormHtml(html: string): WcagAuditResult {
  if (!html.trim()) {
    return { findings: [], passed: true, checksRun: WCAG_CHECK_COUNT, error: "Paste some form HTML to check." };
  }
  if (html.length > WCAG_INPUT_LIMIT) {
    return {
      findings: [],
      passed: false,
      checksRun: WCAG_CHECK_COUNT,
      error: `Input is too large (${(html.length / 1000).toFixed(0)} KB). Paste 500 KB or less — check one form at a time.`,
    };
  }

  const all = parseElements(html);
  interface Pending extends WcagFinding { elementIndex: number; ruleRank: number }
  const findings: Pending[] = [];
  const RANK: Record<string, number> = {
    "button-no-text": 0,
    "link-no-text": 1,
    "input-no-label": 2,
    "select-no-label": 3,
    "textarea-no-label": 4,
    "placeholder-only-label": 5,
    "group-no-fieldset": 6,
    "required-not-conveyed": 7,
    "missing-autocomplete": 8,
    "positive-tabindex": 9,
  };

  const radioCheckbox: ElementNode[] = [];

  all.forEach((node, elementIndex) => {
    const snippet = snippetOf(node);
    const name = resolveAccessibleName(all, node);
    const type = controlType(node);
    const disabled = node.attrs.disabled !== undefined;
    const add = (rule: string, severity: WcagSeverity, criterion: string, message: string, fix: string): void => {
      findings.push({ rule, severity, criterion, message, snippet, fix, elementIndex, ruleRank: RANK[rule] ?? 99 });
    };

    const needsLabel =
      (node.tag === "input" && !LABEL_EXEMPT_INPUT_TYPES[type]) ||
      node.tag === "select" ||
      node.tag === "textarea";

    if (needsLabel && !name) {
      if (node.tag === "select") {
        add(
          "select-no-label",
          "serious",
          "4.1.2 Name, Role, Value",
          "Select has no accessible name: no <label for>, wrapping label, aria-label, or aria-labelledby.",
          'Give the select an id and add a <label for="…">, or an aria-label.',
        );
      } else if (node.tag === "textarea") {
        add(
          "textarea-no-label",
          "serious",
          "4.1.2 Name, Role, Value",
          "Textarea has no accessible name: no <label for>, wrapping label, aria-label, or aria-labelledby.",
          'Give the textarea an id and add a <label for="…">, or an aria-label.',
        );
      } else if (node.attrs.placeholder) {
        add(
          "placeholder-only-label",
          "serious",
          "1.3.1 Info and Relationships",
          "Input relies on its placeholder as the only label. Placeholder text disappears on input and is not a programmatically associated label.",
          "Add a persistent <label for=\"…\"> (or aria-label); keep the placeholder at most as a hint.",
        );
      } else {
        add(
          "input-no-label",
          "critical",
          "4.1.2 Name, Role, Value",
          "Input has no accessible name: no <label for>, wrapping label, aria-label, or aria-labelledby.",
          'Give the input an id and reference it from a <label for="…">, or add aria-label.',
        );
      }
    }

    if (
      node.tag === "input" &&
      AUTOCOMPLETE_TYPES[type] &&
      !node.attrs.autocomplete &&
      (type === "email" || type === "tel" || AUTOCOMPLETE_NAME_HINTS.some((hint) => (node.attrs.name ?? "").includes(hint)))
    ) {
      add(
        "missing-autocomplete",
        "moderate",
        "1.3.5 Identify Input Purpose",
        `Personal-data input (name="${node.attrs.name || "(unnamed)"}", type="${type}") does not declare autocomplete, so browsers and assistive tech cannot infer its purpose.`,
        `Add an autocomplete attribute, e.g. autocomplete="${type === "text" ? "name" : type}".`,
      );
    }

    if (node.tag === "input" && !disabled) {
      const requiredMarked = "required" in node.attrs || node.attrs["aria-required"] === "true";
      const label = name?.text ?? "";
      const visuallyRequired = /\*\s*$|\brequired\b|\bmust\b/i.test(label) || node.attrs.placeholder && /\*\s*$|\brequired\b/i.test(node.attrs.placeholder);
      if (!requiredMarked && visuallyRequired) {
        add(
          "required-not-conveyed",
          "serious",
          "3.3.2 Labels or Instructions",
          "The field is visually marked as required, but neither the required attribute nor aria-required conveys that to assistive technology.",
          'Add the required attribute (preferred: also enables native validation) or aria-required="true".',
        );
      }
    }

    if (node.tag === "button" || (node.tag === "input" && ["submit", "button", "reset"].includes(type)) || node.attrs.role === "button") {
      const text = node.tag === "input" ? node.attrs.value : innerText(node.inner);
      if (!text && !(name && (name.source === "aria-label" || name.source === "aria-labelledby"))) {
        add(
          "button-no-text",
          "critical",
          "4.1.2 Name, Role, Value",
          "Button has no accessible text: empty content and no aria-label or aria-labelledby.",
          "Add visible text inside the button, or an aria-label for icon-only buttons.",
        );
      }
    }

    if (node.tag === "a" && node.attrs.href) {
      const text = innerText(node.inner);
      const altImage = /<img\b[^>]*\balt\s*=\s*(?:"[^"]+"|'[^']+')/i.test(node.inner);
      if (!text && !altImage && !(name && (name.source === "aria-label" || name.source === "aria-labelledby"))) {
        add(
          "link-no-text",
          "critical",
          "2.4.4 Link Purpose (In Context)",
          "Link has no discernible text, no contained image alt text, and no aria-label.",
          "Add descriptive link text, an aria-label, or alt text on the contained image.",
        );
      }
    }

    const tabindex = Number.parseInt(node.attrs.tabindex ?? "", 10);
    if (Number.isFinite(tabindex) && tabindex > 0) {
      add(
        "positive-tabindex",
        "serious",
        "2.4.3 Focus Order",
        `tabindex="${tabindex}" forces a manual tab order that drifts out of sync with the visual order as content changes.`,
        'Use tabindex="0" (or remove the attribute) so focus follows DOM order.',
      );
    }

    if (node.tag === "input" && (type === "radio" || type === "checkbox")) {
      radioCheckbox.push(node);
    }
  });

  // Radio/checkbox groups: two or more same-kind same-name controls outside a
  // fieldset with legend.
  const groups = new Map<string, ElementNode[]>();
  for (const node of radioCheckbox) {
    const key = `${controlType(node)}\u0000${node.attrs.name ?? ""}`;
    const bucket = groups.get(key);
    if (bucket) bucket.push(node);
    else groups.set(key, [node]);
  }
  for (const [key, members] of groups) {
    if (members.length < 2) continue;
    const first = members[0];
    if (!first) continue;
    if (hasFieldsetLegend(first, all)) continue;
    const kind = key.split("\u0000")[0];
    findings.push({
      rule: "group-no-fieldset",
      severity: "serious",
      criterion: "1.3.1 Info and Relationships",
      message: `Group of ${members.length} ${kind} inputs named "${first.attrs.name || "(unnamed)"}" is not contained in a <fieldset> with a <legend>, so the group's purpose is not announced to screen readers.`,
      snippet: snippetOf(first),
      fix: "Wrap the group in <fieldset>…</fieldset> with a <legend> describing the question.",
      elementIndex: all.indexOf(first),
      ruleRank: RANK["group-no-fieldset"] ?? 99,
    });
  }

  findings.sort((a, b) => a.elementIndex - b.elementIndex || a.ruleRank - b.ruleRank);
  const ordered: WcagFinding[] = findings.map(({ elementIndex: _e, ruleRank: _r, ...finding }) => finding);

  return { findings: ordered, passed: ordered.length === 0, checksRun: WCAG_CHECK_COUNT };
}
