import { MongoClient } from "mongodb";
import { setWorkerDbScope } from "../lib/db";
import { requestContext, type RequestContext } from "./request-context";

/**
 * Worker-side per-request Mongo client scope. Same contract as lib/db.ts's
 * Next path: one client per request, closed once the response is flushed.
 * The holder lives on the request context (AsyncLocalStorage), so
 * concurrent requests never share a client and workerd's
 * cross-request-promise restriction is respected. The worker scope is
 * installed once at startup; it always resolves through the CURRENT
 * request's context.
 */
export function installWorkerDbScope(): void {
  setWorkerDbScope({
    getClient: async () => {
      const ctx = requestContext();
      if (!ctx.getDbClient) throw new Error("no db scope on the request context");
      return ctx.getDbClient() as Promise<MongoClient>;
    },
  });
}


/** Adds the lazily-connected, response-closed Mongo client to a request context. */
export function attachDbClient(ctx: RequestContext): void {
  const db: { client?: Promise<MongoClient> } = {};
  ctx.getDbClient = async () => {
    if (!db.client) {
      const uri = process.env.MONGODB_URI;
      if (!uri) throw new Error("MONGODB_URI is not configured");
      const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
      db.client = client.connect().then(
        () => client,
        (err: unknown) => {
          void client.close().catch(() => {});
          db.client = undefined;
          throw err;
        },
      );
      ctx.defer(() => {
        const pending = db.client;
        db.client = undefined;
        return (pending ?? Promise.resolve<MongoClient | null>(null)).then(
          (client) => client?.close().catch(() => {}),
          () => {},
        );
      });
    }
    return db.client;
  };
}
