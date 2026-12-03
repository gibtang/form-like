import { headers } from "next/headers";

/**
 * Canonical public base URL for links that leave the app (email bodies,
 * Telegram pings). BASE_URL wins over the request origin so environments
 * that share the production DB/SES — local `next dev` against .env.local —
 * cannot emit localhost links to real inboxes (issue #46).
 */
export function pickBaseUrl(envBase: string | undefined, fallbackOrigin: string): string {
  const base = envBase?.trim().replace(/\/+$/, "");
  return base || fallbackOrigin;
}

/** Request-origin fallback for contexts without BASE_URL (bare local dev). */
export async function appBaseUrl(): Promise<string> {
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "http";
  const host = h.get("host") ?? "localhost:3000";
  return pickBaseUrl(process.env.BASE_URL, `${proto}://${host}`);
}
