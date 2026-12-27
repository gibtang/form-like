import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server.browser";
import { readSession, type SessionUser } from "./session";
import { requestContextOrNull } from "./request-context";
import "./messagechannel-polyfill";

/**
 * Server-side document rendering for the Hono worker: the same chrome as
 * the Next root layout (globals.css, conditional gtag with the analytics
 * exclusion), plus the head resolved from each route's own metadata export.
 * renderToStaticMarkup keeps the markup byte-comparable with what Next
 * emits for these routes.
 */

export type HeadMeta = {
  title: string;
  description: string | null;
  canonical: string | null;
  robots: string | null;
};

type MetadataLike = {
  title?: string | { absolute?: string; default?: string; template?: string | null } | null;
  description?: string | null;
  alternates?: { canonical?: unknown } | null;
  robots?: { index?: unknown; follow?: unknown } | string | false | null;
};

const ROOT_DEFAULT_TITLE = "Form-like — good forms start with a prompt";
const ROOT_DEFAULT_DESCRIPTION =
  "Describe what you want to ask, shape a thoughtful form with a prompt, and share it with one simple link.";

function titleText(title: NonNullable<MetadataLike["title"]>): string | undefined {
  if (typeof title === "string") return title;
  return title.absolute ?? title.default ?? undefined;
}

function absoluteUrl(value: unknown, base: string): string | null {
  if (typeof value !== "string") return null;
  try {
    return new URL(value, base).toString();
  } catch {
    return null;
  }
}

/** Resolves the head fields the way Next 15 does for the metadata these
 * routes emit (plain strings and canonical URLs only). */
export function resolveHead(meta: MetadataLike | undefined): HeadMeta {
  const base = process.env.BASE_URL ?? "http://localhost:3000";
  const title = meta?.title === undefined || meta?.title === null
    ? undefined
    : titleText(meta.title);
  let canonical: string | null = null;
  const canonicalRaw = meta?.alternates?.canonical;
  if (typeof canonicalRaw === "string") canonical = absoluteUrl(canonicalRaw, base);
  else if (canonicalRaw && typeof canonicalRaw === "object" && "url" in canonicalRaw) {
    canonical = absoluteUrl((canonicalRaw as { url: unknown }).url, base);
  }
  let robots: string | null = null;
  const raw = meta?.robots;
  if (typeof raw === "string") robots = raw;
  else if (raw && typeof raw === "object") {
    const index = raw.index === undefined || raw.index === true || raw.index === "index";
    const follow = raw.follow === undefined || raw.follow === true || raw.follow === "follow";
    robots = `${index ? "index" : "noindex"}, ${follow ? "follow" : "nofollow"}`;
  } else if (raw === false) robots = "noindex, nofollow";
  // Root layout template "%s — Form-like" applies to every non-default title
  // (title.default and title.absolute bypass it, like Next's metadata resolver).
  const template = "%s — Form-like";
  let resolvedTitle = title ?? ROOT_DEFAULT_TITLE;
  if (title !== undefined && typeof meta?.title === "string") {
    resolvedTitle = template.replace("%s", title);
  }
  return {
    title: resolvedTitle,
    description: meta?.description ?? ROOT_DEFAULT_DESCRIPTION,
    canonical,
    robots,
  };
}

async function sessionForAnalytics(): Promise<SessionUser | null> {
  const ctx = requestContextOrNull();
  if (!ctx) return null;
  return readSession(process.env.AUTH_SECRET, ctx.headers.get("cookie"));
}

function GtagScripts({ excluded }: { excluded: boolean }): ReactNode {
  const gaId = process.env.GA_MEASUREMENT_ID;
  if (!gaId) return null;
  if (excluded) return null;
  return (
    <>
      <script async src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} />
      <script
        dangerouslySetInnerHTML={{
          __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`,
        }}
      />
    </>
  );
}

export type Island = { entry: string; props: unknown };

function escapeAttribute(value: string): string {
  return value.replace(/[&<>"']/g, (ch) =>
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&apos;");
}

/** Renders the full document (root layout chrome + page tree), attaching the
 * island bootstrap when the route is interactive. The entry hydrates
 * document.body with the mirrored client tree and the SAME props the server
 * render used. */
export async function renderDocument(meta: HeadMeta, pageTree: ReactNode, island?: Island): Promise<string> {
  const session = await sessionForAnalytics();
  const email = session?.email?.toLowerCase();
  const excluded = (process.env.ANALYTICS_EXCLUDED_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(email ?? "");
  const gtag = renderToStaticMarkup(<GtagScripts excluded={excluded} />);
  const body = renderToStaticMarkup(pageTree);
  const head = [
    '<meta charSet="utf-8"/>',
    '<meta name="viewport" content="width=device-width, initial-scale=1"/>',
    '<meta name="google-adsense-account" content="ca-pub-9773957850101611"/>',
    `<title>${escapeHtml(meta.title)}</title>`,
    meta.description ? `<meta name="description" content="${escapeHtml(meta.description)}"/>` : "",
    meta.robots ? `<meta name="robots" content="${escapeHtml(meta.robots)}"/>` : "",
    meta.canonical ? `<link rel="canonical" href="${escapeHtml(meta.canonical)}"/>` : "",
  ].join("");
  const islandScript = island
    ? `<script type="module" src="/hono/${island.entry}.js" data-island-args="${escapeAttribute(JSON.stringify(island.props))}"></script>`
    : "";
  return `<!DOCTYPE html><html lang="en"><head>${head}<link rel="stylesheet" href="/globals.css"/></head><body>${body}${gtag}${islandScript}</body></html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
