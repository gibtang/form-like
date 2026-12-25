import { createHonoApp, type WorkerEnv } from "./app";

// Hono Worker entry replacing the OpenNext runtime for form-like. Serves the
// full pre-2026-12-23 route set: pages SSR'd from the same React components,
// API route handlers mounted unmodified (exact request/response contracts),
// metadata routes, the https/trailing-slash/auth middleware and real 404s.
export default {
  async fetch(request: Request, env: WorkerEnv, ctx: { waitUntil(promise: Promise<unknown>): void }): Promise<Response> {
    try {
      // The app is rebuilt per request so env vars always line up with the
      // request; route setup is negligible work.
      void ctx;
      return await createHonoApp(env).fetch(request, env);
    } catch (error) {
      console.error("[hono] unhandled error", error);
      return new Response("Internal Server Error", { status: 500 });
    }
  },
};
