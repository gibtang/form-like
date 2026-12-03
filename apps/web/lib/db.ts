import "server-only";
import { after } from "next/server";
import { cache } from "react";
import { MongoClient, type Db } from "mongodb";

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
export const connectDb = cache(async (): Promise<MongoClient> => {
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
});

/** App database: MONGODB_DATABASE_NAME when set, else the URI's db name. */
export async function getDb(): Promise<Db> {
  const client = await connectDb();
  const name = process.env.MONGODB_DATABASE_NAME;
  return name ? client.db(name) : client.db();
}
