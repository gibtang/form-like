/**
 * Issue #77: http requests to form-like.com are answered with 200 instead of
 * a redirect, splitting search attribution between http:// and https:// rows.
 * This helper decides when the edge middleware must 301 to https.
 *
 * Scoped to the production hosts only: localhost dev, LAN self-hosters, and
 * workers.dev previews keep serving plain http.
 */

/**
 * `getHeader` reads from the incoming request; `urlProtocol` is the scheme
 * of the request URL as the runtime saw it (Cloudflare Workers preserve the
 * original scheme; behind Coolify the proxy sets x-forwarded-proto).
 * Returns the https origin to redirect to, or null when the request already
 * qualifies for https (or is none of our business).
 */
export function httpsOriginFor(
  getHeader: (name: string) => string | null,
  urlProtocol: string,
): string | null {
  const rawHost = getHeader("x-forwarded-host") ?? getHeader("host") ?? "";
  const host = (rawHost.split(",")[0] ?? "").trim().toLowerCase();
  // www is included in case the zone routes it here before any www→apex redirect.
  if (host !== "form-like.com" && host !== "www.form-like.com") return null;

  const rawProto = getHeader("x-forwarded-proto") ?? urlProtocol.replace(/:$/, "");
  const proto = (rawProto.split(",")[0] ?? "").trim().toLowerCase();
  if (proto !== "http") return null;

  return `https://${host}`;
}
