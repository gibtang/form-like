/**
 * Client-safe next/headers stub for hydrated islands: no server request
 * scope exists in the browser, so reads return empty values (components
 * that need real request data receive it via serialized island props).
 */
const empty = new Headers();

export function headers(): Headers {
  return empty;
}

export function cookies(): { get(name: string): undefined; getAll(): [] } {
  return { get: () => undefined, getAll: () => [] };
}
