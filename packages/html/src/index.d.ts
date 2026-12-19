/** Type declarations for @form-like/html (hand-written; no build step). */

export const DEFAULT_BASE_URL: string;
export const RESIZE_MESSAGE_TYPE: "formlike:resize";
export const RESIZE_MESSAGE_SOURCE: "form-like";

export interface EmbedUrlOptions {
  /** Form-like origin; defaults to https://form-like.com. */
  baseUrl?: string;
}

/** Build the iframe src for a published form. Throws on invalid ids/URLs. */
export function embedUrl(formId: string, options?: EmbedUrlOptions): string;

/** Validate + normalize a base URL (https, or http on localhost). */
export function normalizeBaseUrl(baseUrl: string): string;

/** Parse a resize payload; integer px height, or null when not a resize message. */
export function parseResizeMessage(data: unknown): number | null;

export interface IframeSnippetOptions extends EmbedUrlOptions {
  /** Initial/static height in px. Default 600. */
  height?: number;
  /** Accessible iframe title. */
  title?: string;
}

/** No-JS fallback: the plain iframe snippet as a string. */
export function iframeSnippet(formId: string, options?: IframeSnippetOptions): string;

export interface EmbedFormOptions extends EmbedUrlOptions {
  /** Published form id (`frm_…`) from your dashboard link. */
  formId: string;
  /** Container element or CSS selector; defaults to document.body. */
  target?: string | HTMLElement;
  /** Initial iframe height in px. Default 600. */
  height?: number;
  /** Accessible iframe title. */
  title?: string;
  /** Grow/shrink with the form via postMessage. Default true. */
  autoResize?: boolean;
}

export interface EmbedHandle {
  iframe: HTMLIFrameElement;
  /** Remove the resize listener and the iframe from the DOM. */
  destroy(): void;
}

/** Embed a published form and start auto-resizing. */
export function embedForm(options: EmbedFormOptions): EmbedHandle;
