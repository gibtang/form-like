/**
 * Client-safe next/headers stub for hydrated islands: no server request
 * scope exists in the browser. Anything that actually calls these at
 * runtime on the client is a bug, so access throws.
 */
export function headers(): never {
  throw new Error("next/headers is server-only; this island imported it on the client");
}

export function cookies(): never {
  throw new Error("next/headers is server-only; this island imported it on the client");
}
