import "server-only";
import { after } from "next/server";
import { cache } from "react";
import { MongoClient, type Db } from "mongodb";

/**
 * Dual-runtime plumbing: under Next, connectDb is the react-cache()-memoized
 * per-request client below. The Hono worker installs requestDbClient() in
 * its request scope and this module defers to it — the same guarantee (one
 * client per request, closed post-response) without the Next runtime.
 */
type WorkerDbScope = { getClient(): Promise<MongoClient> };
let workerScope: WorkerDbScope | null = null;

/** Installed by the worker's db middleware; never set under Next. */
export function setWorkerDbScope(scope: WorkerDbScope | null): void {
  workerScope = scope;
}

/** Test hook: swap the underlying db factory (in-memory fake). */
let testFactory: (() => Promise<Db>) | null = null;
export function __setDbFactoryForTests(factory: (() => Promise<Db>) | null): void {
  testFactory = factory;
}

/**
 * Per-REQUEST Mongo client. workerd (Cloudflare Workers) forbids promises
 * created in one request from settling in another
 * (handle_cross_request_promise_resolution): a client cached on globalThis
 * leaves driver-internal promises (pool checkout, topology monitoring) that
 * settle in later requests and get dropped, so DB ops 500 with "This
 * promise was created by a request that has since ended". React cache()
 * scopes the memo to the current request; after() closes the client once
 * the response is sent so sockets do not accumulate.
 */
async function connectDbUncached(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured");
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
  try {
    await client.connect();
  } catch (err) {
    void client.close().catch(() => {});
    throw err;
  }
  after(() => client.close().catch(() => {}));
  return client;
}

export const connectDb = cache(async (): Promise<MongoClient> => {
  // Handlers only await connectDb() for its side effects (per-request
  // client + post-response close); the models always go through getDb().
  if (testFactory) return testFactory() as unknown as MongoClient;
  if (workerScope) return workerScope.getClient();
  return connectDbUncached();
});

/** App database: MONGODB_DATABASE_NAME when set, else the URI's db name. */
export async function getDb(): Promise<Db> {
  if (testFactory) return testFactory();
  const client = await connectDb();
  const name = process.env.MONGODB_DATABASE_NAME;
  return name ? client.db(name) : client.db();
}
