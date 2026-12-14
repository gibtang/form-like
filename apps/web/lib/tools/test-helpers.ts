import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

/**
 * Waits for a server to listen on a free loopback port and returns its
 * address. Executor-form Promise: Promise.withResolvers needs Node 22, the
 * repo's dev machines may run Node 20.
 */
export async function addressInfoOf(server: Server): Promise<AddressInfo> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const info = server.address();
  if (info === null || typeof info === "string") throw new Error("expected a TCP AddressInfo");
  return info;
}

/** Closes a test server and waits for the callback form of close. */
export function closeServer(server: Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}
