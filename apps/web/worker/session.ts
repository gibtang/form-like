import { hkdfSync } from "node:crypto";

/**
 * Auth.js JWT session verification for the Hono worker, compatible with the
 * tokens `@auth/core` issues (JWE, dir + A256GCM). The CEK is HKDF-derived
 * exactly as @auth/core/jwt.ts does:
 *   hkdf("sha256", AUTH_SECRET, salt, `Auth.js Generated Encryption Key (${salt})`, 32)
 * with salt = the cookie name ("authjs.session-token"). Read-only: enough
 * for the middleware gating and the layout's analytics exclusion; sign-in
 * flows stay on the Auth.js core.
 */
const COOKIE_BASE = "authjs.session-token";
// Production (https) issues the __Secure- prefixed cookie; the HKDF salt is
// the cookie name as issued (@auth/core passes cookies.sessionToken.name).
const COOKIE_NAMES = [`__Secure-${COOKIE_BASE}`, COOKIE_BASE];

const text = new TextEncoder();

function base64UrlDecode(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const raw = Buffer.from(padded, "base64");
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  out.set(raw);
  return out;
}

function encryptionKey(secret: string, salt: string): Uint8Array<ArrayBuffer> {
  const derived = hkdfSync("sha256", secret, salt, `Auth.js Generated Encryption Key (${salt})`, 32) as unknown as number[];
  const out = new Uint8Array(new ArrayBuffer(derived.length));
  out.set(derived);
  return out;
}

export type SessionUser = {
  id?: string;
  email?: string | null;
  name?: string | null;
  expires?: string;
};

/** Parses the (possibly chunked) session cookie value; null when absent. */
function sessionCookie(cookieHeader: string): { value: string; name: string } | null {
  const parts = cookieHeader.split(";").map((part) => part.trim());
  for (const name of COOKIE_NAMES) {
    const chunkPattern = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\.(\\d+))?$`);
    const chunks = new Map<number, string>();
    for (const part of parts) {
      const eq = part.indexOf("=");
      if (eq === -1) continue;
      const match = chunkPattern.exec(part.slice(0, eq));
      if (!match) continue;
      chunks.set(match[2] ? Number(match[2]) : 0, part.slice(eq + 1));
    }
    if (chunks.size > 0) {
      const value = [...chunks.keys()].sort((a, b) => a - b).map((k) => chunks.get(k)).join("");
      return { value, name };
    }
  }
  return null;
}

/** Decrypts the session cookie; null when absent, invalid, or expired. */
export async function readSession(secret: string | undefined, cookieHeader: string | null): Promise<SessionUser | null> {
  if (!secret || !cookieHeader) return null;
  const cookie = sessionCookie(cookieHeader);
  if (!cookie) return null;
  const { value: tokenValue, name: salt } = cookie;
  // Compact JWE: protectedHeader.encryptedKey(unused for dir).iv.ciphertext.tag
  const parts = tokenValue.split(".");
  if (parts.length !== 5) return null;
  const [headerPart, , ivPart, ciphertextPart, tagPart] = parts as [string, string, string, string, string];
  try {
    const header = JSON.parse(Buffer.from(base64UrlDecode(headerPart)).toString("utf8")) as { alg?: string; enc?: string };
    if (header.alg !== "dir" || header.enc !== "A256GCM") return null;
    const key = await crypto.subtle.importKey("raw", encryptionKey(secret, salt), "AES-GCM", false, ["decrypt"]);
    const iv = base64UrlDecode(ivPart);
    const ciphertext = base64UrlDecode(ciphertextPart);
    const tag = base64UrlDecode(tagPart);
    const joined = new Uint8Array(ciphertext.length + tag.length);
    joined.set(ciphertext);
    joined.set(tag, ciphertext.length);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: text.encode(headerPart), tagLength: 128 },
      key,
      joined,
    );
    const payload = JSON.parse(Buffer.from(new Uint8Array(plain)).toString("utf8")) as SessionUser;
    return payload;
  } catch {
    return null;
  }
}
