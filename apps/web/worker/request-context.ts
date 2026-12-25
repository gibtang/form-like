import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Request scope for the Hono worker: the ambient values the Next runtime
 * normally provides implicitly — request headers/URL, `after()` callbacks,
 * the per-request Mongo client. Next route modules and lib code are reused
 * unmodified; the shims (next/server, next/headers, lib/db) read from here.
 */
export type RequestContext = {
  headers: Headers;
  url: URL;
  /** Deferred callbacks from next/server `after()`; flushed post-response. */
  deferred: Array<Promise<unknown>>;
  /** Callbacks registered via defer(); STARTED inside scheduleFlush's
   *  waitUntil (post-response), not at registration time. */
  deferFns: Array<() => unknown>;
  defer(fn: () => unknown): void;
  /** Lazily created per-request Mongo client (set by the db middleware). */
  getDbClient?: () => Promise<unknown>;
};

const storage = new AsyncLocalStorage<RequestContext>();

export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

export function requestContext(): RequestContext {
  const ctx = storage.getStore();
  if (!ctx) {
    throw new Error("no request context: called outside the Hono request scope");
  }
  return ctx;
}

/** Best-effort context for renderers that legitimately run outside a request
 * (module init, direct component tests): undefined instead of throwing. */
export function requestContextOrNull(): RequestContext | undefined {
  return storage.getStore();
}

export function createRequestContext(headers: Headers, url: URL): RequestContext {
  const ctx: RequestContext = {
    headers,
    url,
    deferred: [],
    deferFns: [],
    // Store the callback; scheduleFlush starts it inside waitUntil once the
    // response is out. Starting it here (as a microtask) would run
    // `after()` work MID-request — e.g. closing the per-request Mongo
    // client at the handler's first await boundary.
    defer(fn) {
      ctx.deferFns.push(fn as () => unknown);
    },
  };
  return ctx;
}
