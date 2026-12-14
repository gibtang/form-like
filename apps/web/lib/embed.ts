/**
 * Embed widget mechanics (issue #53): the copyable iframe snippet shown in
 * the dashboard and on the /embed docs page. Pure string builders so tests
 * assert the exact snippet.
 */

export interface EmbedOptions {
  /** iframe height in px; hosts resize by editing the snippet. */
  height?: number;
}

export function embedSrc(origin: string, formId: string): string {
  return `${origin.replace(/\/+$/, "")}/embed/${formId}`;
}

export function embedSnippet(origin: string, formId: string, height = 600): string {
  return [
    `<iframe`,
    `  src="${embedSrc(origin, formId)}"`,
    `  width="100%"`,
    `  height="${height}"`,
    `  style="border:0;border-radius:12px;background:#ffffff"`,
    `  loading="lazy"`,
    `  title="Form — powered by form-like"`,
    `></iframe>`,
  ].join("\n");
}
