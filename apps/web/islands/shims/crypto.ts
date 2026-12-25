/**
 * Client stub for lib/crypto (node:crypto based). Hydrated islands never
 * call these — they exist to keep type-level imports resolvable. Any actual
 * client call is a bug and fails loudly.
 */
export function sha256Hex(): string {
  throw new Error("lib/crypto is server-only");
}
export async function hashPassword(): Promise<string> {
  throw new Error("lib/crypto is server-only");
}
export async function verifyPassword(): Promise<boolean> {
  throw new Error("lib/crypto is server-only");
}
export function randomToken(): string {
  throw new Error("lib/crypto is server-only");
}
