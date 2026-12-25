// next/navigation surface used by the ported route modules. notFound() throws
// the same digest Next uses so the worker's error boundary can turn a miss
// into a real 404; usePathname feeds analytics-consent, which only reads it
// inside effects — SSR gets "", the client gets the real location.
export const NEXT_NOT_FOUND_DIGEST = "NEXT_NOT_FOUND";

export class NextNotFoundError extends Error {
  readonly digest = NEXT_NOT_FOUND_DIGEST;
  name = "NextNotFoundError";

  constructor() {
    super("NEXT_NOT_FOUND");
  }
}

export function notFound(): never {
  throw new NextNotFoundError();
}

// Next stamps framework errors with a `digest` string property at runtime;
// the property is not part of the DOM lib Error type, so one named widening
// covers both this shim's error and the real next/navigation one thrown by
// Next-side code (the parity tests rely on both).
type NextDigestedError = Error & { digest?: string };

export function isNextNotFoundError(error: unknown): boolean {
  return error instanceof NextNotFoundError
    || (error instanceof Error && (error as NextDigestedError).digest === NEXT_NOT_FOUND_DIGEST);
}

export function usePathname(): string {
  return typeof window === "undefined" ? "" : window.location.pathname;
}

// Server-side redirect() used by page modules (create, claim, dashboard).
// Throws a digest-tagged error; the Hono layer converts it into a 307/303
// with an absolute same-origin Location, exactly like Next's internal
// redirect handling.
export const NEXT_REDIRECT_DIGEST_PREFIX = "NEXT_REDIRECT;";

export function redirect(url: string, type: "replace" | "push" = "replace"): never {
  const error = new Error("NEXT_REDIRECT") as Error & { digest?: string };
  error.digest = `${NEXT_REDIRECT_DIGEST_PREFIX}${type};${url};`;
  throw error;
}

// usePathname/useRouter surface for client components. The worker SSRs
// client components without hydration; hooks return inert stubs that keep
// the initial render identical.
export function useRouter(): { push(): void; replace(): void; back(): void; refresh(): void; prefetch(): void } {
  return { push() {}, replace() {}, back() {}, refresh() {}, prefetch() {} };
}

export function useSearchParams(): URLSearchParams {
  return typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search);
}

export function useParams(): Record<string, string> {
  return {};
}

export function useSelectedLayoutSegments(): string[] {
  return [];
}
