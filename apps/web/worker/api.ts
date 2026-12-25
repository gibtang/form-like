import type { Context, Hono } from "hono";
import { NextRequest } from "./next-shims/server";
import { createRequestContext, runWithRequestContext, type RequestContext } from "./request-context";
import type { WorkerEnv } from "./app";

/**
 * Adapter that mounts form-like's Next API route modules (imported
 * UNMODIFIED) onto Hono routes. The handlers keep their exact contracts —
 * status codes, JSON/error shapes, redirect flows — because the same module
 * code runs; only the transport differs. The request enters the worker's
 * AsyncLocalStorage scope so the shims (next/server after(), next/headers,
 * the db scope) resolve ambient request state.
 */
export type RouteModule = {
  GET?: unknown;
  POST?: unknown;
  PUT?: unknown;
  PATCH?: unknown;
  DELETE?: unknown;
  HEAD?: unknown;
  OPTIONS?: unknown;
};

type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

function asHandler(value: unknown): Handler | null {
  return typeof value === "function" ? (value as Handler) : null;
}

/** Flush after() callbacks (and the attached db client close) off the
 * response path via waitUntil; without an execution context (Node tests)
 * the flush is awaited inline. */
export function scheduleFlush(c: Context<{ Bindings: WorkerEnv }>, ctx: RequestContext): void {
  const task = (async () => {
    // Start after()/defer callbacks here — inside waitUntil, after the
    // response is out — instead of as registration-time microtasks.
    for (const fn of ctx.deferFns) {
      try {
        await Promise.resolve().then(fn);
      } catch (err) {
        console.error("[hono] after() callback failed:", err instanceof Error ? err.message : err);
      }
    }
    for (const deferred of ctx.deferred) await deferred;
  })();
  try {
    c.executionCtx.waitUntil(task);
  } catch {
    void task;
  }
}

export function mountRouteModule(
  app: Hono<{ Bindings: WorkerEnv }>,
  path: string,
  module: RouteModule,
): void {
  for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const) {
    const handler = asHandler(module[method]);
    if (!handler) continue;
    app.on(method, path, async (c: Context<{ Bindings: WorkerEnv }>) => {
      const url = new URL(c.req.url);
      const ctx = createRequestContext(c.req.raw.headers, url);
      const params = Promise.resolve(c.req.param() as Record<string, string>);
      const response = await runWithRequestContext(ctx, () =>
        handler(new NextRequest(c.req.raw), { params }));
      scheduleFlush(c, ctx);
      return response;
    });
  }
}
