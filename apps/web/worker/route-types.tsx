import type { ReactNode } from "react";
import { NEXT_NOT_FOUND_DIGEST, NextNotFoundError, redirect as navigationRedirect, notFound } from "./next-shims/navigation";

/**
 * Structural view of Next's Metadata (the real type has extra variants
 * these routes never emit).
 */
export type MetadataLike = {
  title?: string | { absolute?: string; default?: string; template?: string | null } | null;
  description?: string | null;
  alternates?: { canonical?: unknown } | null;
  robots?: { index?: unknown; follow?: unknown } | string | false | null;
};

export type RouteParams = Record<string, string>;
export type RouteSearchParams = Record<string, string | string[] | undefined>;

export type PageProps = {
  params?: Promise<RouteParams>;
  searchParams?: Promise<RouteSearchParams>;
};

type PageComponent = (props: never) => ReactNode | Promise<ReactNode>;
type MetadataFactory = (props: never) => MetadataLike | Promise<MetadataLike>;

export type PageRoute = {
  page: PageComponent;
  metadata?: MetadataLike | MetadataFactory;
};

const REDIRECT_DIGEST = "NEXT_REDIRECT";

export class NextRedirectError extends Error {
  readonly digest = `${REDIRECT_DIGEST};`;
  name = "NextRedirectError";
  constructor(readonly location: string) {
    super("NEXT_REDIRECT");
  }
}

export function isNextNotFoundError(error: unknown): boolean {
  return error instanceof NextNotFoundError
    || (error instanceof Error && (error as Error & { digest?: string }).digest === NEXT_NOT_FOUND_DIGEST);
}

export function isNextRedirectError(error: unknown): error is NextRedirectError {
  return error instanceof NextRedirectError
    || (error instanceof Error && typeof (error as Error & { digest?: string }).digest === "string"
      && (error as Error & { digest?: string }).digest!.startsWith(REDIRECT_DIGEST));
}

/** Call a page or generateMetadata outside the Next runtime: Next's typed
 * routes make params/searchParams required promise props that a plain
 * worker render does not have; the props cross one unchecked boundary here. */
export function callRoute<P extends PageProps>(fn: (props: never) => P | Promise<P> | unknown, props: P): Promise<P> {
  return Promise.resolve(fn(props as never)) as Promise<P>;
}

export { navigationRedirect, notFound };
